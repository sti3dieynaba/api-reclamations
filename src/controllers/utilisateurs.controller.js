const service = require('../services/utilisateurs.service');

module.exports = {
  inscrire: async (req, res) => res.status(201).json(await service.creer(req.valide.body)),
  connecter: async (req, res) => res.json(await service.connecter(req.valide.body)),

  profil: async (req, res) =>
    res.json({ ...(await service.trouver(req.user.id)), permissions: req.user.permissions }),
  modifierProfil: async (req, res) => res.json(await service.modifier(req.user.id, req.valide.body)),
  changerMotDePasse: async (req, res) => {
    await service.changerMotDePasse(req.user.id, req.valide.body);
    res.status(204).end();
  },

  lister: async (req, res) => res.json(await service.lister(req.valide.query)),
  creer: async (req, res) => res.status(201).json(await service.creer(req.valide.body)),
  detail: async (req, res) => res.json(await service.trouver(req.valide.params.id)),
  modifier: async (req, res) =>
    res.json(await service.administrer(req.user, req.valide.params.id, req.valide.body)),
  desactiver: async (req, res) =>
    res.json(await service.administrer(req.user, req.valide.params.id, { actif: false })),
  techniciens: async (req, res) => res.json(await service.listerTechniciens()),

  roles: async (req, res) => res.json(await service.listerRoles()),
  permissions: async (req, res) => res.json(await service.listerPermissions()),
  definirPermissions: async (req, res) =>
    res.json(await service.definirPermissions(req.valide.params.nom, req.valide.body.permissions)),
};
