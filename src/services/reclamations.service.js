const fs = require('fs/promises');
const path = require('path');
const { uploadsDir } = require('../config/env');
const { query, transaction } = require('../config/db');
const { TRANSITIONS } = require('../config/constantes');
const { ErreurApi } = require('../middlewares/erreurs');
const { notifier, gestionnaires } = require('./notifications.service');

const SELECT = `SELECT c.*, a.prenom || ' ' || a.nom AS auteur, t.prenom || ' ' || t.nom AS technicien
  FROM reclamations c
  JOIN utilisateurs a ON a.id = c.auteur_id
  LEFT JOIN utilisateurs t ON t.id = c.technicien_id`;

const estEquipe = (user) => user.peut('interventions:traiter') || user.peut('interventions:affecter');
const estTerminee = (r) => ['CLOTUREE', 'REJETEE'].includes(r.statut);

/** Qui voit quoi : ses réclamations, celles qu'on traite, et les ouvertes pour un technicien. */
function peutVoir(user, r) {
  return user.peut('reclamations:voir_toutes')
    || r.auteur_id === user.id
    || r.technicien_id === user.id
    || (user.peut('interventions:traiter') && r.statut === 'OUVERTE');
}

/** Charge une réclamation visible par l'utilisateur ; sinon 404, sans révéler qu'elle existe. */
async function trouver(user, id) {
  const { rows } = await query(`${SELECT} WHERE c.id = $1`, [id]);
  if (!rows[0] || !peutVoir(user, rows[0])) throw new ErreurApi(404, 'Réclamation introuvable.');
  return rows[0];
}

/** Même contrôle, en verrouillant la ligne contre les modifications simultanées. */
async function verrouiller(client, user, id) {
  const { rows } = await client.query('SELECT * FROM reclamations WHERE id = $1 FOR UPDATE', [id]);
  if (!rows[0] || !peutVoir(user, rows[0])) throw new ErreurApi(404, 'Réclamation introuvable.');
  return rows[0];
}

const journaliser = (client, r, acteur, action, ancienne, nouvelle, commentaire) => client.query(
  `INSERT INTO historique (reclamation_id, acteur_id, action, ancienne_valeur, nouvelle_valeur, commentaire)
   VALUES ($1, $2, $3, $4, $5, $6)`,
  [r.id, acteur.id, action, ancienne ?? null, nouvelle, commentaire ?? null]);

async function creer(user, { titre, description, categorie, localisation }) {
  const id = await transaction(async (c) => {
    const { rows: [r] } = await c.query(
      `INSERT INTO reclamations (titre, description, categorie, localisation, auteur_id)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, reference`,
      [titre, description, categorie, localisation ?? null, user.id]);
    await journaliser(c, r, user, 'CREATION', null, 'OUVERTE');
    await notifier(c, {
      destinataires: await gestionnaires(c), acteurId: user.id, reclamationId: r.id,
      message: `Nouvelle réclamation ${r.reference} : ${titre}`,
    });
    return r.id;
  });
  return trouver(user, id);
}

async function lister(user, { page, limite, statut, priorite, categorie, technicienId, recherche }) {
  // La condition de visibilité reprend exactement les règles de peutVoir().
  const { rows } = await query(
    `${SELECT.replace('SELECT', 'SELECT count(*) OVER()::int AS total,')}
     WHERE ($1 OR c.auteur_id = $2 OR c.technicien_id = $2 OR ($3 AND c.statut = 'OUVERTE'))
       AND ($4::text IS NULL OR c.statut = $4) AND ($5::text IS NULL OR c.priorite = $5)
       AND ($6::text IS NULL OR c.categorie = $6) AND ($7::int IS NULL OR c.technicien_id = $7)
       AND ($8::text IS NULL OR concat_ws(' ', c.reference, c.titre, c.description) ILIKE '%' || $8 || '%')
     ORDER BY array_position(ARRAY['CRITIQUE','HAUTE','NORMALE','BASSE'], c.priorite::text), c.id DESC
     LIMIT $9 OFFSET $10`,
    [user.peut('reclamations:voir_toutes'), user.id, user.peut('interventions:traiter'),
      statut ?? null, priorite ?? null, categorie ?? null, technicienId ?? null, recherche ?? null,
      limite, (page - 1) * limite]);
  return { total: rows[0]?.total ?? 0, page, limite, donnees: rows.map(({ total, ...r }) => r) };
}

async function detail(user, id) {
  const reclamation = await trouver(user, id);
  return { ...reclamation, piecesJointes: await listerPieces(user, id) };
}

async function modifier(user, id, champs) {
  await transaction(async (c) => {
    const r = await verrouiller(c, user, id);
    if (r.auteur_id !== user.id) throw new ErreurApi(403, 'Seul l\'auteur peut modifier sa réclamation.');
    if (r.statut !== 'OUVERTE') throw new ErreurApi(409, 'La réclamation est déjà prise en charge.');
    await c.query(
      `UPDATE reclamations SET titre = COALESCE($2, titre), description = COALESCE($3, description),
         categorie = COALESCE($4, categorie), localisation = CASE WHEN $5 THEN $6 ELSE localisation END,
         date_maj = now() WHERE id = $1`,
      [id, champs.titre ?? null, champs.description ?? null, champs.categorie ?? null,
        'localisation' in champs, champs.localisation ?? null]);
  });
  return trouver(user, id);
}

async function supprimer(user, id) {
  await trouver(user, id);
  const pieces = await transaction(async (c) => {
    const { rows } = await c.query('SELECT nom_stocke FROM pieces_jointes WHERE reclamation_id = $1', [id]);
    await c.query('DELETE FROM reclamations WHERE id = $1', [id]);
    return rows;
  });
  await supprimerFichiers(pieces.map((p) => p.nom_stocke));
}

// ---------- Interventions ----------

async function affecter(user, id, { technicienId, commentaire }) {
  await transaction(async (c) => {
    const r = await verrouiller(c, user, id);
    if (estTerminee(r) || r.statut === 'RESOLUE') throw new ErreurApi(409, 'Cette réclamation est déjà traitée.');
    if (r.technicien_id === technicienId) throw new ErreurApi(409, 'Ce technicien est déjà affecté.');
    const { rows: [tech] } = await c.query(
      `SELECT u.id, u.prenom || ' ' || u.nom AS nom FROM utilisateurs u JOIN roles r ON r.id = u.role_id
       WHERE u.id = $1 AND u.actif AND r.nom = 'TECHNICIEN'`, [technicienId]);
    if (!tech) throw new ErreurApi(400, 'Le compte choisi n\'est pas un technicien actif.');
    await attribuer(c, user, r, tech, 'AFFECTEE', commentaire);
    await notifier(c, {
      destinataires: [tech.id], acteurId: user.id, reclamationId: id,
      message: `La réclamation ${r.reference} vous est affectée.`,
    });
  });
  return trouver(user, id);
}

/** Un technicien prend lui-même une réclamation encore libre. */
async function prendreEnCharge(user, id) {
  await transaction(async (c) => {
    const r = await verrouiller(c, user, id);
    if (r.statut !== 'OUVERTE') throw new ErreurApi(409, 'Cette réclamation n\'est plus disponible.');
    await attribuer(c, user, r, { id: user.id, nom: `${user.prenom} ${user.nom}` }, 'EN_COURS');
  });
  return trouver(user, id);
}

async function attribuer(c, acteur, r, tech, statut, commentaire) {
  const { rows } = await c.query(
    `SELECT prenom || ' ' || nom AS nom FROM utilisateurs WHERE id = $1`, [r.technicien_id]);
  await c.query(
    `UPDATE reclamations SET technicien_id = $2, statut = $3, date_affectation = now(), date_maj = now()
     WHERE id = $1`, [r.id, tech.id, statut]);
  await journaliser(c, r, acteur, 'AFFECTATION', rows[0]?.nom, tech.nom, commentaire);
  if (r.statut !== statut) await journaliser(c, r, acteur, 'STATUT', r.statut, statut);
  await notifier(c, {
    destinataires: [r.auteur_id, r.technicien_id], acteurId: acteur.id, reclamationId: r.id,
    message: `La réclamation ${r.reference} est confiée à ${tech.nom}.`,
  });
}

/** Droit de l'utilisateur sur une transition déjà reconnue valide. */
function peutChangerStatut(user, r, nouveau) {
  if (user.peut('interventions:affecter')) return true;
  if (r.statut === 'RESOLUE') return r.auteur_id === user.id; // l'auteur valide ou rouvre
  return r.technicien_id === user.id && user.peut('interventions:traiter') && nouveau !== 'REJETEE';
}

async function changerStatut(user, id, { statut, commentaire }) {
  await transaction(async (c) => {
    const r = await verrouiller(c, user, id);
    if (!TRANSITIONS[r.statut].includes(statut)) {
      const possibles = TRANSITIONS[r.statut].join(', ') || 'aucun';
      throw new ErreurApi(409, `Passage de ${r.statut} à ${statut} impossible. Statuts possibles : ${possibles}.`);
    }
    if (!peutChangerStatut(user, r, statut)) throw new ErreurApi(403, 'Vous ne pouvez pas effectuer ce changement de statut.');
    if (statut === 'REJETEE' && !commentaire) throw new ErreurApi(400, 'Un commentaire est obligatoire pour rejeter.');
    await c.query(
      `UPDATE reclamations SET statut = $2::text, date_maj = now(),
         date_resolution = CASE WHEN $2::text = 'RESOLUE' THEN now() WHEN $2::text = 'EN_COURS' THEN NULL ELSE date_resolution END,
         date_cloture = CASE WHEN $2::text IN ('CLOTUREE','REJETEE') THEN now() END
       WHERE id = $1`, [id, statut]);
    await journaliser(c, r, user, 'STATUT', r.statut, statut, commentaire);
    await notifier(c, {
      destinataires: [r.auteur_id, r.technicien_id], acteurId: user.id, reclamationId: id,
      message: `La réclamation ${r.reference} passe au statut ${statut}.`,
    });
  });
  return trouver(user, id);
}

async function changerPriorite(user, id, priorite) {
  await transaction(async (c) => {
    const r = await verrouiller(c, user, id);
    if (estTerminee(r)) throw new ErreurApi(409, 'Cette réclamation est terminée.');
    if (r.priorite === priorite) return;
    await c.query('UPDATE reclamations SET priorite = $2, date_maj = now() WHERE id = $1', [id, priorite]);
    await journaliser(c, r, user, 'PRIORITE', r.priorite, priorite);
    await notifier(c, {
      destinataires: [r.technicien_id], acteurId: user.id, reclamationId: id,
      message: `La réclamation ${r.reference} passe en priorité ${priorite}.`,
    });
  });
  return trouver(user, id);
}

async function historique(user, id) {
  await trouver(user, id);
  const { rows } = await query(
    `SELECT h.id, h.action, h.ancienne_valeur, h.nouvelle_valeur, h.commentaire, h.date_action,
            u.prenom || ' ' || u.nom AS acteur
     FROM historique h JOIN utilisateurs u ON u.id = h.acteur_id
     WHERE h.reclamation_id = $1 ORDER BY h.id`, [id]);
  return rows;
}

// ---------- Commentaires ----------

async function commenter(user, id, { contenu, interne }) {
  if (interne && !estEquipe(user)) throw new ErreurApi(403, 'Les notes internes sont réservées à l\'équipe technique.');
  return transaction(async (c) => {
    const r = await verrouiller(c, user, id);
    if (estTerminee(r)) throw new ErreurApi(409, 'Cette réclamation est terminée.');
    const { rows: [commentaire] } = await c.query(
      `INSERT INTO commentaires (reclamation_id, auteur_id, contenu, interne) VALUES ($1, $2, $3, $4)
       RETURNING id, contenu, interne, date_creation`, [id, user.id, contenu, interne]);
    await notifier(c, {
      // Une note interne ne doit pas être signalée à l'auteur de la réclamation.
      destinataires: interne ? [r.technicien_id].filter((t) => t !== r.auteur_id) : [r.auteur_id, r.technicien_id],
      acteurId: user.id, reclamationId: id,
      message: `Nouveau commentaire sur la réclamation ${r.reference}.`,
    });
    return { ...commentaire, auteur: `${user.prenom} ${user.nom}`, role: user.role };
  });
}

async function listerCommentaires(user, id) {
  await trouver(user, id);
  const { rows } = await query(
    `SELECT m.id, m.contenu, m.interne, m.date_creation, u.prenom || ' ' || u.nom AS auteur, r.nom AS role
     FROM commentaires m JOIN utilisateurs u ON u.id = m.auteur_id JOIN roles r ON r.id = u.role_id
     WHERE m.reclamation_id = $1 AND ($2 OR NOT m.interne) ORDER BY m.id`, [id, estEquipe(user)]);
  return rows;
}

// ---------- Pièces jointes ----------

const supprimerFichiers = (noms) =>
  Promise.all(noms.map((n) => fs.rm(path.join(uploadsDir, n), { force: true })));

async function verifierAjoutPiece(user, id) {
  const r = await trouver(user, id);
  const autorise = r.auteur_id === user.id || r.technicien_id === user.id || user.peut('interventions:affecter');
  if (!autorise) throw new ErreurApi(403, 'Vous ne pouvez pas ajouter de pièce jointe ici.');
  if (estTerminee(r)) throw new ErreurApi(409, 'Cette réclamation est terminée.');
}

async function ajouterPieces(user, id, fichiers) {
  if (!fichiers?.length) throw new ErreurApi(400, 'Aucun fichier reçu (champ « fichiers »).');
  try {
    return await transaction(async (c) => {
      const pieces = [];
      for (const f of fichiers) {
        // multer lit le nom en latin1 : on rétablit les accents.
        const nom = Buffer.from(f.originalname, 'latin1').toString('utf8').slice(0, 255);
        const { rows } = await c.query(
          `INSERT INTO pieces_jointes (reclamation_id, auteur_id, nom_original, nom_stocke, type_mime, taille)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, nom_original, type_mime, taille, date_ajout`,
          [id, user.id, nom, f.filename, f.mimetype, f.size]);
        pieces.push(rows[0]);
      }
      return pieces;
    });
  } catch (err) {
    await supprimerFichiers(fichiers.map((f) => f.filename)); // pas de fichier orphelin
    throw err;
  }
}

async function listerPieces(user, id) {
  await trouver(user, id);
  const { rows } = await query(
    `SELECT id, nom_original, type_mime, taille, date_ajout FROM pieces_jointes
     WHERE reclamation_id = $1 ORDER BY id`, [id]);
  return rows;
}

async function trouverPiece(user, id, pieceId) {
  await trouver(user, id);
  const { rows } = await query(
    'SELECT * FROM pieces_jointes WHERE id = $1 AND reclamation_id = $2', [pieceId, id]);
  if (!rows[0]) throw new ErreurApi(404, 'Pièce jointe introuvable.');
  return rows[0];
}

module.exports = {
  creer, lister, detail, modifier, supprimer, affecter, prendreEnCharge, changerStatut, changerPriorite,
  historique, commenter, listerCommentaires, verifierAjoutPiece, ajouterPieces, listerPieces, trouverPiece,
};
