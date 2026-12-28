require('./env');
const { Pool } = require('pg');

// pg lit PGHOST, PGPORT, PGUSER, PGPASSWORD et PGDATABASE dans l'environnement.
const pool = new Pool();
pool.on('error', (err) => console.error('Erreur PostgreSQL :', err.message));

/** Exécute fn dans une transaction : tout est validé, ou rien ne l'est. */
async function transaction(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultat = await fn(client);
    await client.query('COMMIT');
    return resultat;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { pool, query: (sql, params) => pool.query(sql, params), transaction };
