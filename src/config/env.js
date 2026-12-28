const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

module.exports = {
  port: Number(process.env.PORT) || 3000,
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  bcryptRounds: Number(process.env.BCRYPT_ROUNDS) || 10,
  uploadsDir: path.join(__dirname, '../../uploads'),
};
