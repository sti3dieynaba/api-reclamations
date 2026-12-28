const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const { chargerSession } = require('../services/utilisateurs.service');
const { ErreurApi } = require('./erreurs');

/** Vérifie le jeton JWT et charge l'utilisateur avec ses permissions dans req.user. */
async function authentifier(req, res, next) {
  const [type, jeton] = (req.headers.authorization || '').split(' ');
  if (type !== 'Bearer' || !jeton) throw new ErreurApi(401, 'Authentification requise.');
  let contenu;
  try {
    contenu = jwt.verify(jeton, jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new ErreurApi(401, 'Jeton invalide ou expiré.');
  }
  // Relu en base à chaque requête : une désactivation ou un changement de rôle agit tout de suite.
  const user = await chargerSession(contenu.sub);
  if (!user || !user.actif) throw new ErreurApi(401, 'Compte inexistant ou désactivé.');
  user.peut = (permission) => user.permissions.includes(permission);
  req.user = user;
  next();
}

/** Autorise la route si l'utilisateur possède la permission demandée. */
const exiger = (permission) => (req, res, next) =>
  next(req.user.peut(permission) ? undefined : new ErreurApi(403, 'Accès refusé : permission insuffisante.'));

module.exports = { authentifier, exiger };
