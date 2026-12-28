const { Router } = require('express');
const { rateLimit } = require('express-rate-limit');
const c = require('../controllers/utilisateurs.controller');
const s = require('../validators/schemas');
const valider = require('../middlewares/valider');
const { authentifier, exiger } = require('../middlewares/auth');

const router = Router();

// Freine les essais de mots de passe : 20 échecs maximum par quart d'heure et par adresse IP.
const limiteConnexion = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 20, skipSuccessfulRequests: true,
  standardHeaders: true, legacyHeaders: false,
  message: { erreur: 'Trop de tentatives. Réessayez dans 15 minutes.' },
});

router.post('/auth/inscription', limiteConnexion, valider({ body: s.inscription }), c.inscrire);
router.post('/auth/connexion', limiteConnexion, valider({ body: s.connexion }), c.connecter);

router.get('/profil', authentifier, c.profil);
router.patch('/profil', authentifier, valider({ body: s.profil }), c.modifierProfil);
router.put('/profil/mot-de-passe', authentifier, valider({ body: s.changementMotDePasse }), c.changerMotDePasse);

const gererComptes = [authentifier, exiger('utilisateurs:gerer')];
router.get('/utilisateurs', gererComptes, valider({ query: s.listeUtilisateurs }), c.lister);
router.post('/utilisateurs', gererComptes, valider({ body: s.creationUtilisateur }), c.creer);
router.get('/utilisateurs/:id', gererComptes, valider({ params: s.id }), c.detail);
router.patch('/utilisateurs/:id', gererComptes, valider({ params: s.id, body: s.modificationUtilisateur }), c.modifier);
router.delete('/utilisateurs/:id', gererComptes, valider({ params: s.id }), c.desactiver);
router.get('/techniciens', authentifier, exiger('interventions:affecter'), c.techniciens);

const gererRoles = [authentifier, exiger('roles:gerer')];
router.get('/roles', gererRoles, c.roles);
router.get('/permissions', gererRoles, c.permissions);
router.put('/roles/:nom/permissions', gererRoles, valider({ params: s.nomRole, body: s.permissionsRole }), c.definirPermissions);

module.exports = router;
