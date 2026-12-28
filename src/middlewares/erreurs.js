const multer = require('multer');

/** Erreur prévue par l'application, renvoyée telle quelle au client. */
class ErreurApi extends Error {
  constructor(statut, message, details) {
    super(message);
    this.statut = statut;
    this.details = details;
  }
}

const introuvable = (req, res, next) =>
  next(new ErreurApi(404, `Route introuvable : ${req.method} ${req.path}`));

// Express reconnaît un gestionnaire d'erreurs à ses quatre paramètres.
// eslint-disable-next-line no-unused-vars
function gestionErreurs(err, req, res, next) {
  let { statut, message } = err;
  if (err instanceof multer.MulterError) {
    statut = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    message = {
      LIMIT_FILE_SIZE: 'Fichier trop volumineux (5 Mo maximum).',
      LIMIT_FILE_COUNT: 'Trop de fichiers (5 maximum).',
      LIMIT_UNEXPECTED_FILE: 'Champ de fichier inattendu : utilisez « fichiers » (5 maximum).',
    }[err.code] || 'Envoi de fichier invalide.';
  } else if (err.type === 'entity.parse.failed') {
    statut = 400;
    message = 'Corps JSON invalide.';
  } else if (err.type === 'entity.too.large') {
    statut = 413;
    message = 'Requête trop volumineuse.';
  } else if (err.code === '23505') { // violation d'unicité PostgreSQL
    statut = 409;
    message = 'Cette valeur existe déjà.';
  }
  if (!statut) {
    console.error(err); // le détail reste dans les journaux du serveur
    statut = 500;
    message = 'Erreur interne du serveur.';
  }
  res.status(statut).json({ erreur: message, ...(err.details && { details: err.details }) });
}

module.exports = { ErreurApi, introuvable, gestionErreurs };
