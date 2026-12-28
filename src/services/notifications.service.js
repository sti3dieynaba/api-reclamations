const { query } = require('../config/db');
const { ErreurApi } = require('../middlewares/erreurs');

/** Crée une notification par destinataire, sauf pour l'auteur de l'action. */
async function notifier(client, { destinataires, acteurId, reclamationId, message }) {
  const ids = [...new Set(destinataires)].filter((id) => id && id !== acteurId);
  if (!ids.length) return;
  await client.query(
    `INSERT INTO notifications (destinataire_id, reclamation_id, message)
     SELECT unnest($1::int[]), $2::int, $3::text`, [ids, reclamationId, message]);
}

/** Identifiants des comptes actifs qui peuvent affecter les interventions. */
async function gestionnaires(client) {
  const { rows } = await client.query(
    `SELECT u.id FROM utilisateurs u JOIN role_permissions p ON p.role_id = u.role_id
     WHERE u.actif AND p.permission_code = 'interventions:affecter'`);
  return rows.map((r) => r.id);
}

async function lister(userId, { page, limite, nonLues }) {
  const { rows } = await query(
    `SELECT id, reclamation_id, message, lue, date_creation FROM notifications
     WHERE destinataire_id = $1 AND (NOT $2 OR NOT lue) ORDER BY id DESC LIMIT $3 OFFSET $4`,
    [userId, nonLues, limite, (page - 1) * limite]);
  const total = await query(
    `SELECT count(*) FILTER (WHERE NOT $2 OR NOT lue)::int AS total,
            count(*) FILTER (WHERE NOT lue)::int AS non_lues
     FROM notifications WHERE destinataire_id = $1`, [userId, nonLues]);
  return { ...total.rows[0], page, limite, donnees: rows };
}

async function marquerLue(userId, id) {
  const { rows } = await query(
    `UPDATE notifications SET lue = TRUE WHERE id = $1 AND destinataire_id = $2
     RETURNING id, reclamation_id, message, lue, date_creation`, [id, userId]);
  if (!rows[0]) throw new ErreurApi(404, 'Notification introuvable.');
  return rows[0];
}

const toutMarquerLu = async (userId) => ({
  modifiees: (await query('UPDATE notifications SET lue = TRUE WHERE destinataire_id = $1 AND NOT lue', [userId])).rowCount,
});

module.exports = { notifier, gestionnaires, lister, marquerLue, toutMarquerLu };
