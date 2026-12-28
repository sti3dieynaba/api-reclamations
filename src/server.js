const { port, jwtSecret } = require('./config/env');

if (jwtSecret.length < 32) {
  console.error('JWT_SECRET doit contenir au moins 32 caractères (voir .env.example).');
  process.exit(1);
}

const app = require('./app');
const { pool } = require('./config/db');

pool.query('SELECT 1')
  .then(() => app.listen(port, (err) => {
    if (err) throw err;
    console.log(`API : http://localhost:${port}/api — documentation : http://localhost:${port}/api/docs`);
  }))
  .catch((err) => {
    console.error('Connexion à PostgreSQL impossible :', err.message || err.code);
    process.exit(1);
  });
