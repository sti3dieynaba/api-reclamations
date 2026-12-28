const crypto = require('crypto');
const multer = require('multer');
const { uploadsDir } = require('../config/env');
const { ErreurApi } = require('./erreurs');

// L'extension vient du type autorisé, jamais du nom envoyé par le client.
const TYPES = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'text/plain': '.txt',
};

module.exports = multer({
  storage: multer.diskStorage({
    destination: uploadsDir,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + TYPES[file.mimetype]),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) =>
    TYPES[file.mimetype]
      ? cb(null, true)
      : cb(new ErreurApi(415, 'Type de fichier refusé (PNG, JPEG, WEBP, PDF ou TXT).')),
}).array('fichiers', 5);
