const service = require('../services/statistiques.service');

module.exports = {
  resume: async (req, res) => res.json(await service.resume()),
  techniciens: async (req, res) => res.json(await service.techniciens()),
};
