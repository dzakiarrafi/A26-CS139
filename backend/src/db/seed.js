import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pool from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FEATURED_IDS = new Set(['PRD-001', 'PRD-002', 'PRD-005', 'PRD-017', 'PRD-018']);

function parseCsvLine(line) {
  const values = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

async function seed() {
  try {
    const csvPath = path.resolve(__dirname, '../../../ml-restock/Dataset/clean_master_produk.csv');
    const raw = await fs.readFile(csvPath, 'utf-8');
    const rows = raw.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(1);

    let inserted = 0;
    for (const line of rows) {
      const [
        productId,
        namaProduk,
        aliasBuku,
        kategori,
        satuan,
        hargaJual,
        stokTersedia,
        stokMinimum,
        lokasiRak,
        sumberData,
      ] = parseCsvLine(line);

      const res = await pool.query(
        `INSERT INTO products (
          product_id, nama_produk_standar, alias_utama_buku, kategori, satuan,
          harga_jual_standar, stok_tersedia, stok_minimum, lokasi_rak, sumber_data, is_featured
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (product_id) DO NOTHING`,
        [
          productId,
          namaProduk,
          aliasBuku,
          kategori,
          satuan,
          Number(hargaJual),
          Number(stokTersedia),
          Number(stokMinimum),
          lokasiRak,
          sumberData,
          FEATURED_IDS.has(productId),
        ],
      );
      if (res.rowCount > 0) inserted += 1;
    }

    console.log(`Seeding selesai: ${inserted} produk baru masuk (total CSV: ${rows.length} SKU).`);
  } catch (error) {
    console.error('Seeding gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

seed();
