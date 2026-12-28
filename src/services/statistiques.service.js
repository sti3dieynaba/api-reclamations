const { query } = require('../config/db');

const HEURES = (debut) => `round((avg(extract(epoch FROM date_resolution - ${debut})) / 3600)::numeric, 2)::float`;

async function resume() {
  const [totaux, statut, priorite, categorie] = await Promise.all([
    query(`SELECT count(*)::int AS total,
             count(*) FILTER (WHERE statut = 'OUVERTE')::int AS ouvertes,
             count(*) FILTER (WHERE statut IN ('AFFECTEE','EN_COURS','EN_ATTENTE'))::int AS en_cours,
             count(*) FILTER (WHERE statut IN ('RESOLUE','CLOTUREE'))::int AS resolues,
             count(*) FILTER (WHERE statut = 'REJETEE')::int AS rejetees,
             ${HEURES('date_creation')} AS delai_moyen_heures
           FROM reclamations`),
    ...['statut', 'priorite', 'categorie'].map((col) =>
      query(`SELECT ${col} AS cle, count(*)::int AS nombre FROM reclamations GROUP BY 1 ORDER BY 1`)),
  ]);
  const objet = ({ rows }) => Object.fromEntries(rows.map((r) => [r.cle, r.nombre]));
  return {
    ...totaux.rows[0],
    parStatut: objet(statut), parPriorite: objet(priorite), parCategorie: objet(categorie),
  };
}

/** Performance par technicien, calculée sur les réclamations qui lui sont actuellement confiées. */
async function techniciens() {
  const { rows } = await query(
    `SELECT u.id, u.prenom || ' ' || u.nom AS technicien,
            count(c.id)::int AS total_affectees,
            count(c.id) FILTER (WHERE c.statut IN ('AFFECTEE','EN_COURS','EN_ATTENTE'))::int AS en_cours,
            count(c.id) FILTER (WHERE c.statut IN ('RESOLUE','CLOTUREE'))::int AS resolues,
            COALESCE(round(100.0 * count(c.id) FILTER (WHERE c.statut IN ('RESOLUE','CLOTUREE'))
              / NULLIF(count(c.id), 0), 1), 0)::float AS taux_resolution,
            ${HEURES('date_affectation')} AS delai_moyen_heures
     FROM utilisateurs u JOIN roles r ON r.id = u.role_id
     LEFT JOIN reclamations c ON c.technicien_id = u.id
     WHERE r.nom = 'TECHNICIEN' OR c.id IS NOT NULL
     GROUP BY u.id ORDER BY resolues DESC, technicien`);
  return rows;
}

module.exports = { resume, techniciens };
