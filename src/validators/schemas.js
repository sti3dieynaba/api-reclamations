const { z } = require('zod');
const { STATUTS, PRIORITES, CATEGORIES, ROLES } = require('../config/constantes');

z.config(z.locales.fr());

const texte = (min, max) => z.string().trim().min(min).max(max);
const entier = z.coerce.number().int().positive().max(2147483647);
const email = z.string().trim().toLowerCase().pipe(z.email().max(150));
// bcrypt ignore ce qui dépasse 72 octets : on refuse donc au-delà.
const motDePasse = z.string().min(8)
  .refine((v) => Buffer.byteLength(v) <= 72, 'Le mot de passe dépasse 72 octets.');
const nonVide = (schema) => schema.refine((o) => Object.keys(o).length > 0, 'Aucun champ à modifier.');
const pagination = { page: entier.max(100000).default(1), limite: entier.max(100).default(20) };
const booleenQuery = z.enum(['true', 'false']).transform((v) => v === 'true');

const identite = { nom: texte(1, 80), prenom: texte(1, 80), telephone: texte(6, 30).nullable().optional() };
const role = z.enum(ROLES);

const reclamation = {
  titre: texte(3, 150),
  description: texte(5, 5000),
  categorie: z.enum(CATEGORIES),
  localisation: texte(1, 150).nullable(),
};

module.exports = {
  id: z.object({ id: entier }),
  idPiece: z.object({ id: entier, pieceId: entier }),
  nomRole: z.object({ nom: role }),
  inscription: z.object({ ...identite, email, motDePasse }),
  connexion: z.object({ email, motDePasse: z.string().min(1) }),
  profil: nonVide(z.object({ ...identite, email }).partial()),
  changementMotDePasse: z.object({ ancien: z.string().min(1), nouveau: motDePasse }),
  creationUtilisateur: z.object({ ...identite, email, motDePasse, role }),
  modificationUtilisateur: nonVide(z.object({ ...identite, email, role, actif: z.boolean() }).partial()),
  listeUtilisateurs: z.object({ ...pagination, role: role.optional(), actif: booleenQuery.optional(), recherche: texte(1, 100).optional() }),
  permissionsRole: z.object({ permissions: z.array(z.string()).max(50) }),
  creationReclamation: z.object({
    ...reclamation,
    categorie: reclamation.categorie.default('AUTRE'),
    localisation: reclamation.localisation.optional(),
  }),
  modificationReclamation: nonVide(z.object(reclamation).partial()),
  listeReclamations: z.object({
    ...pagination,
    statut: z.enum(STATUTS).optional(),
    priorite: z.enum(PRIORITES).optional(),
    categorie: z.enum(CATEGORIES).optional(),
    technicienId: entier.optional(),
    recherche: texte(1, 100).optional(),
  }),
  affectation: z.object({ technicienId: entier, commentaire: texte(1, 1000).optional() }),
  statut: z.object({ statut: z.enum(STATUTS), commentaire: texte(1, 1000).optional() }),
  priorite: z.object({ priorite: z.enum(PRIORITES) }),
  commentaire: z.object({ contenu: texte(1, 3000), interne: z.boolean().default(false) }),
  listeNotifications: z.object({ ...pagination, nonLues: booleenQuery.default(false) }),
};
