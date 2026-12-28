const { Router } = require('express');
const c = require('../controllers/reclamations.controller');
const s = require('../validators/schemas');
const valider = require('../middlewares/valider');
const upload = require('../middlewares/upload');
const { authentifier, exiger } = require('../middlewares/auth');

const router = Router();
router.use(authentifier);
const id = valider({ params: s.id });

router.get('/', valider({ query: s.listeReclamations }), c.lister);
router.post('/', exiger('reclamations:creer'), valider({ body: s.creationReclamation }), c.creer);
router.get('/:id', id, c.detail);
router.patch('/:id', id, valider({ body: s.modificationReclamation }), c.modifier);
router.delete('/:id', exiger('reclamations:supprimer'), id, c.supprimer);

router.post('/:id/affectation', exiger('interventions:affecter'), id, valider({ body: s.affectation }), c.affecter);
router.post('/:id/prise-en-charge', exiger('interventions:traiter'), id, c.prendreEnCharge);
router.patch('/:id/statut', id, valider({ body: s.statut }), c.changerStatut);
router.patch('/:id/priorite', exiger('interventions:priorite'), id, valider({ body: s.priorite }), c.changerPriorite);
router.get('/:id/historique', id, c.historique);

router.get('/:id/commentaires', id, c.listerCommentaires);
router.post('/:id/commentaires', id, valider({ body: s.commentaire }), c.commenter);

router.get('/:id/pieces-jointes', id, c.listerPieces);
router.post('/:id/pieces-jointes', id, c.verifierAjoutPiece, upload, c.ajouterPieces);
router.get('/:id/pieces-jointes/:pieceId', valider({ params: s.idPiece }), c.telecharger);

module.exports = router;
