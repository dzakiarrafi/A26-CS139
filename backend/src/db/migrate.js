import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function migrate() {
  try {
    const sql = await fs.readFile(path.join(__dirname, 'schema.sql'), 'utf-8');
    await pool.query(sql);
    console.log('Migrasi database berhasil dijalankan.');
  } catch (error) {
    console.error('Migrasi gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

migrate();
