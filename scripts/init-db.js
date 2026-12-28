// Crée la base si elle n'existe pas, puis applique sql/schema.sql.
require('../src/config/env');
const fs = require('fs');
const path = require('path');
const { Client, escapeIdentifier } = require('pg');

async function main() {
  const base = process.env.PGDATABASE;
  if (!base) throw new Error('PGDATABASE est absent : copiez .env.example en .env.');

  const admin = new Client({ database: 'postgres' });
  await admin.connect();
  try {
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [base]);
    if (!rowCount) {
      await admin.query(`CREATE DATABASE ${escapeIdentifier(base)}`);
      console.log(`Base « ${base} » créée.`);
    }
  } finally {
    await admin.end();
  }

  const client = new Client();
  await client.connect();
  try {
    // Garde-fou : ne pas effacer des données existantes sans --force.
    const { rows } = await client.query("SELECT to_regclass('public.reclamations') AS t");
    if (rows[0].t && !process.argv.includes('--force')) {
      throw new Error('Les tables existent déjà. Pour tout effacer et recréer : npm run db:init -- --force');
    }
    const sql = fs.readFileSync(path.join(__dirname, '../sql/schema.sql'), 'utf8');
    await client.query(`BEGIN; ${sql}; COMMIT;`);
    console.log('Schéma installé.');
  } finally {
    await client.end();
  }
}

main().catch((e) => { console.error('Échec :', e.message || e.code); process.exit(1); });
