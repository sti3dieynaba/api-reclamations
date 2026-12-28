const service = require('../services/reclamations.service');
const { uploadsDir } = require('../config/env');

module.exports = {
  creer: async (req, res) => res.status(201).json(await service.creer(req.user, req.valide.body)),
  lister: async (req, res) => res.json(await service.lister(req.user, req.valide.query)),
  detail: async (req, res) => res.json(await service.detail(req.user, req.valide.params.id)),
  modifier: async (req, res) =>
    res.json(await service.modifier(req.user, req.valide.params.id, req.valide.body)),
  supprimer: async (req, res) => {
    await service.supprimer(req.user, req.valide.params.id);
    res.status(204).end();
  },

  affecter: async (req, res) =>
    res.json(await service.affecter(req.user, req.valide.params.id, req.valide.body)),
  prendreEnCharge: async (req, res) =>
    res.json(await service.prendreEnCharge(req.user, req.valide.params.id)),
  changerStatut: async (req, res) =>
    res.json(await service.changerStatut(req.user, req.valide.params.id, req.valide.body)),
  changerPriorite: async (req, res) =>
    res.json(await service.changerPriorite(req.user, req.valide.params.id, req.valide.body.priorite)),
  historique: async (req, res) => res.json(await service.historique(req.user, req.valide.params.id)),

  commenter: async (req, res) =>
    res.status(201).json(await service.commenter(req.user, req.valide.params.id, req.valide.body)),
  listerCommentaires: async (req, res) =>
    res.json(await service.listerCommentaires(req.user, req.valide.params.id)),

  // Contrôle fait avant multer, pour ne rien écrire sur le disque sans autorisation.
  verifierAjoutPiece: async (req, res, next) => {
    await service.verifierAjoutPiece(req.user, req.valide.params.id);
    next();
  },
  ajouterPieces: async (req, res) =>
    res.status(201).json(await service.ajouterPieces(req.user, req.valide.params.id, req.files)),
  listerPieces: async (req, res) => res.json(await service.listerPieces(req.user, req.valide.params.id)),
  telecharger: async (req, res) => {
    const { id, pieceId } = req.valide.params;
    const piece = await service.trouverPiece(req.user, id, pieceId);
    res.type(piece.type_mime);
    res.download(piece.nom_stocke, piece.nom_original, { root: uploadsDir });
  },
};
