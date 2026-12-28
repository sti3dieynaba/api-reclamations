const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { query, transaction } = require('../config/db');
const { ErreurApi } = require('../middlewares/erreurs');

// Le mot de passe haché n'est jamais sélectionné ici.
const SELECT = `SELECT u.id, u.nom, u.prenom, u.email, u.telephone, r.nom AS role, u.actif, u.date_creation
  FROM utilisateurs u JOIN roles r ON r.id = u.role_id`;
// Empreinte factice : la connexion prend le même temps que l'email existe ou non.
const HASH_FACTICE = bcrypt.hashSync('compte-inexistant', env.bcryptRounds);

async function chargerSession(id) {
  const { rows } = await query(
    `SELECT u.id, u.nom, u.prenom, u.actif, r.nom AS role,
            ARRAY(SELECT permission_code::text FROM role_permissions WHERE role_id = r.id ORDER BY 1) AS permissions
     FROM utilisateurs u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`, [id]);
  return rows[0];
}

async function trouver(id) {
  const { rows } = await query(`${SELECT} WHERE u.id = $1`, [id]);
  if (!rows[0]) throw new ErreurApi(404, 'Utilisateur introuvable.');
  return rows[0];
}

async function creer({ nom, prenom, email, telephone, motDePasse, role = 'UTILISATEUR' }) {
  const hash = await bcrypt.hash(motDePasse, env.bcryptRounds);
  const { rows } = await query(
    `INSERT INTO utilisateurs (nom, prenom, email, telephone, mot_de_passe, role_id)
     SELECT $1, $2, $3, $4, $5, id FROM roles WHERE nom = $6
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [nom, prenom, email, telephone ?? null, hash, role]);
  if (!rows[0]) throw new ErreurApi(409, 'Cet email est déjà utilisé.');
  return trouver(rows[0].id);
}

async function connecter({ email, motDePasse }) {
  const { rows } = await query('SELECT id, mot_de_passe, actif FROM utilisateurs WHERE email = $1', [email]);
  const compte = rows[0];
  const correct = await bcrypt.compare(motDePasse, compte ? compte.mot_de_passe : HASH_FACTICE);
  if (!compte || !correct) throw new ErreurApi(401, 'Email ou mot de passe incorrect.');
  if (!compte.actif) throw new ErreurApi(403, 'Ce compte est désactivé.');
  const token = jwt.sign({}, env.jwtSecret, { subject: String(compte.id), expiresIn: env.jwtExpiresIn });
  return { token, type: 'Bearer', expireDans: env.jwtExpiresIn, utilisateur: await trouver(compte.id) };
}

async function lister({ page, limite, role, actif, recherche }) {
  const { rows } = await query(
    `${SELECT.replace('SELECT', 'SELECT count(*) OVER()::int AS total,')}
     WHERE ($1::text IS NULL OR r.nom = $1) AND ($2::boolean IS NULL OR u.actif = $2)
       AND ($3::text IS NULL OR concat_ws(' ', u.prenom, u.nom, u.email) ILIKE '%' || $3 || '%')
     ORDER BY u.id LIMIT $4 OFFSET $5`,
    [role ?? null, actif ?? null, recherche ?? null, limite, (page - 1) * limite]);
  return { total: rows[0]?.total ?? 0, page, limite, donnees: rows.map(({ total, ...u }) => u) };
}

async function modifier(id, champs) {
  const { rowCount } = await query(
    `UPDATE utilisateurs SET
       nom = COALESCE($2, nom), prenom = COALESCE($3, prenom), email = COALESCE($4, email),
       telephone = CASE WHEN $5 THEN $6 ELSE telephone END,
       role_id = COALESCE((SELECT id FROM roles WHERE nom = $7), role_id),
       actif = COALESCE($8, actif)
     WHERE id = $1`,
    [id, champs.nom ?? null, champs.prenom ?? null, champs.email ?? null,
      'telephone' in champs, champs.telephone ?? null, champs.role ?? null, champs.actif ?? null]);
  if (!rowCount) throw new ErreurApi(404, 'Utilisateur introuvable.');
  return trouver(id);
}

/** Modification par un administrateur, qui ne peut pas se retirer ses propres droits. */
async function administrer(acteur, id, champs) {
  if (acteur.id === id && (champs.role || champs.actif === false)) {
    throw new ErreurApi(409, 'Vous ne pouvez pas changer votre propre rôle ni désactiver votre compte.');
  }
  return modifier(id, champs);
}

async function changerMotDePasse(id, { ancien, nouveau }) {
  const { rows } = await query('SELECT mot_de_passe FROM utilisateurs WHERE id = $1', [id]);
  if (!(await bcrypt.compare(ancien, rows[0].mot_de_passe))) {
    throw new ErreurApi(400, 'Ancien mot de passe incorrect.');
  }
  await query('UPDATE utilisateurs SET mot_de_passe = $2 WHERE id = $1',
    [id, await bcrypt.hash(nouveau, env.bcryptRounds)]);
}

async function listerTechniciens() {
  const { rows } = await query(
    `SELECT u.id, u.nom, u.prenom, u.email,
            count(c.id) FILTER (WHERE c.statut IN ('AFFECTEE','EN_COURS','EN_ATTENTE'))::int AS charge
     FROM utilisateurs u JOIN roles r ON r.id = u.role_id
     LEFT JOIN reclamations c ON c.technicien_id = u.id
     WHERE r.nom = 'TECHNICIEN' AND u.actif GROUP BY u.id ORDER BY charge, u.nom`);
  return rows;
}

async function listerRoles() {
  const { rows } = await query(
    `SELECT r.nom, r.description,
            ARRAY(SELECT permission_code::text FROM role_permissions WHERE role_id = r.id ORDER BY 1) AS permissions
     FROM roles r ORDER BY r.id`);
  return rows;
}

const listerPermissions = async () =>
  (await query('SELECT code, description FROM permissions ORDER BY code')).rows;

async function definirPermissions(nom, permissions) {
  if (nom === 'ADMINISTRATEUR') {
    throw new ErreurApi(409, 'Les permissions de l\'administrateur ne sont pas modifiables.');
  }
  const codes = [...new Set(permissions)];
  await transaction(async (c) => {
    const connues = await c.query('SELECT code FROM permissions WHERE code = ANY($1)', [codes]);
    if (connues.rowCount !== codes.length) throw new ErreurApi(400, 'Permission inconnue dans la liste.');
    const { rows } = await c.query('SELECT id FROM roles WHERE nom = $1 FOR UPDATE', [nom]);
    await c.query('DELETE FROM role_permissions WHERE role_id = $1', [rows[0].id]);
    await c.query('INSERT INTO role_permissions SELECT $1::int, unnest($2::text[])', [rows[0].id, codes]);
  });
  return (await listerRoles()).find((r) => r.nom === nom);
}

module.exports = {
  chargerSession, trouver, creer, connecter, lister, modifier, administrer, changerMotDePasse,
  listerTechniciens, listerRoles, listerPermissions, definirPermissions,
};
