const service = require('../services/notifications.service');

module.exports = {
  lister: async (req, res) => res.json(await service.lister(req.user.id, req.valide.query)),
  marquerLue: async (req, res) => res.json(await service.marquerLue(req.user.id, req.valide.params.id)),
  toutMarquerLu: async (req, res) => res.json(await service.toutMarquerLu(req.user.id)),
};
