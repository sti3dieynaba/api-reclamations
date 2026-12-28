const { Router } = require('express');
const notifications = require('../controllers/notifications.controller');
const statistiques = require('../controllers/statistiques.controller');
const s = require('../validators/schemas');
const valider = require('../middlewares/valider');
const { authentifier, exiger } = require('../middlewares/auth');

const router = Router();
router.get('/sante', (req, res) => res.json({ statut: 'ok' }));
router.use(require('./utilisateurs.routes'));
router.use('/reclamations', require('./reclamations.routes'));

router.get('/notifications', authentifier, valider({ query: s.listeNotifications }), notifications.lister);
router.patch('/notifications/lues', authentifier, notifications.toutMarquerLu);
router.patch('/notifications/:id/lue', authentifier, valider({ params: s.id }), notifications.marquerLue);

router.get('/statistiques', authentifier, exiger('statistiques:voir'), statistiques.resume);
router.get('/statistiques/techniciens', authentifier, exiger('statistiques:voir'), statistiques.techniciens);

module.exports = router;
