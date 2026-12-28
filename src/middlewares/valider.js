const { ErreurApi } = require('./erreurs');

/** Valide body, query ou params avec un schéma zod ; le résultat est placé dans req.valide. */
const valider = (schemas) => (req, res, next) => {
  req.valide = { ...req.valide };
  for (const [source, schema] of Object.entries(schemas)) {
    const r = schema.safeParse(req[source] ?? {});
    if (!r.success) {
      const details = r.error.issues.map((i) => ({ champ: i.path.join('.') || source, message: i.message }));
      return next(new ErreurApi(400, 'Données invalides.', details));
    }
    req.valide[source] = r.data;
  }
  next();
};

module.exports = valider;
