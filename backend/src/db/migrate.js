import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SCHEMA_VERSION = '001_initial_schema';

async function migrate() {
  try {
    const sql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf-8');
    await pool.query(sql);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version VARCHAR(64) PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await pool.query(
      `INSERT INTO schema_migrations (version)
       VALUES ($1)
       ON CONFLICT (version) DO NOTHING`,
      [SCHEMA_VERSION],
    );
    console.log(`Migrasi database berhasil dijalankan (versi: ${SCHEMA_VERSION}).`);
  } catch (error) {
    console.error('Migrasi gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

migrate();
