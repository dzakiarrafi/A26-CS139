import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../auth.js';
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

    const txCsvPath = path.resolve(__dirname, '../../../ml-restock/Dataset/clean_transaksi_penjualan.csv');
    const txRaw = await fs.readFile(txCsvPath, 'utf-8');
    const txRows = txRaw.split(/\r?\n/).filter((l) => l.trim().length > 0).slice(1);

    let txInserted = 0;
    const chunkSize = 500;
    for (let start = 0; start < txRows.length; start += chunkSize) {
      const chunk = txRows.slice(start, start + chunkSize);
      const placeholders = [];
      const values = [];

      chunk.forEach((line, index) => {
        const [
          transactionId,
          tanggal,
          productId,
          qtyTerjual,
          hargaSatuan,
          uangMasuk,
          uangKeluar,
          metodeBayar,
          statusPembayaran,
          sumberData,
        ] = parseCsvLine(line);

        const base = index * 10;
        placeholders.push(
          `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10})`,
        );
        values.push(
          transactionId,
          tanggal,
          productId,
          Math.round(Number(qtyTerjual)),
          Number(hargaSatuan),
          Number(uangMasuk),
          Number(uangKeluar),
          metodeBayar || 'Tunai',
          statusPembayaran || 'Lunas',
          sumberData || 'Sintetis_Tim_Simulasi',
        );
      });

      const txRes = await pool.query(
        `INSERT INTO transactions (
          transaction_id, tanggal, product_id, qty_terjual, harga_satuan,
          uang_masuk, uang_keluar, metode_bayar, status_pembayaran, sumber_data
        ) VALUES ${placeholders.join(', ')}
        ON CONFLICT (transaction_id) DO NOTHING`,
        values,
      );
      txInserted += txRes.rowCount || 0;
    }

    console.log(
      `Seeding transaksi selesai: ${txInserted} transaksi baru masuk (total CSV: ${txRows.length} baris).`,
    );

    const adminUsername = process.env.SEED_ADMIN_USERNAME?.trim() || 'admin_silungkang';
    const adminPassword = process.env.SEED_ADMIN_PASSWORD?.trim();
    if (adminPassword) {
      const userRes = await pool.query(
        `INSERT INTO users (username, nama, role, password_hash)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (username) DO NOTHING`,
        [
          adminUsername,
          'Staf Operasional Silungkang Musik',
          'admin',
          hashPassword(adminPassword),
        ],
      );
      console.log(
        `Seeding user admin (${adminUsername}): ${userRes.rowCount > 0 ? 'berhasil dibuat' : 'sudah terdaftar'}.`,
      );
    } else {
      console.log('Seeding user admin dilewati: SEED_ADMIN_PASSWORD belum disetel di environment.');
    }
  } catch (error) {
    console.error('Seeding gagal:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

seed();
