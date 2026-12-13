import express from 'express';
import pool from './db.js';
import { ok, run, validate } from './middleware.js';
import { updateSettingsSchema } from './schemas.js';

export const DEFAULT_STORE_SETTINGS = {
  store_name: 'Silungkang Music & Sports',
  whatsapp_number: '0851-5978-5585',
  store_address: 'Jl. Permindo No. 36, Padang Barat, Padang',
  store_description: 'Temukan beragam perlengkapan musik dan olahraga berkualitas dalam satu toko.',
  notify_low_stock: true,
  notify_new_transaction: true,
};

const SETTINGS_COLUMNS = 'store_name, whatsapp_number, store_address, store_description, notify_low_stock, notify_new_transaction, updated_at';
const PUBLIC_SETTINGS_COLUMNS = 'store_name, whatsapp_number, store_address, store_description, updated_at';

/**
 * Mengambil profil toko publik untuk halaman katalog tanpa mengekspos preferensi notifikasi internal.
 */
export function getPublicSettingsHandler(db = pool) {
  return run(async (_req, res) => {
    await db.query('INSERT INTO store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
    const { rows } = await db.query(
      `SELECT ${PUBLIC_SETTINGS_COLUMNS}
       FROM store_settings
       WHERE id = 1
       LIMIT 1`,
    );
    const row = rows[0] || {};
    return ok(res, 'Profil toko publik berhasil diambil', {
      store_name: row.store_name?.trim() || DEFAULT_STORE_SETTINGS.store_name,
      whatsapp_number: row.whatsapp_number?.trim() || DEFAULT_STORE_SETTINGS.whatsapp_number,
      store_address: row.store_address?.trim() || DEFAULT_STORE_SETTINGS.store_address,
      store_description: row.store_description?.trim() || DEFAULT_STORE_SETTINGS.store_description,
      updated_at: row.updated_at || null,
    });
  });
}

/**
 * Mengambil pengaturan toko baris tunggal (id = 1); membuat baris default jika belum ada.
 */
export function getSettingsHandler(db = pool) {
  return run(async (_req, res) => {
    await db.query('INSERT INTO store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING');
    const { rows } = await db.query(
      `SELECT ${SETTINGS_COLUMNS}
       FROM store_settings
       WHERE id = 1
       LIMIT 1`,
    );
    return ok(res, 'Pengaturan toko berhasil diambil', rows[0] || { ...DEFAULT_STORE_SETTINGS });
  });
}

/**
 * Memperbarui profil toko dan preferensi notifikasi pada baris tunggal (id = 1).
 */
export function updateSettingsHandler(db = pool) {
  return run(async (req, res) => {
    const {
      store_name: storeName,
      whatsapp_number: whatsappNumber = '',
      store_address: storeAddress = '',
      store_description: storeDescription = '',
      notify_low_stock: notifyLowStock = true,
      notify_new_transaction: notifyNewTransaction = true,
    } = req.body;

    const { rows } = await db.query(
      `INSERT INTO store_settings (
         id,
         store_name,
         whatsapp_number,
         store_address,
         store_description,
         notify_low_stock,
         notify_new_transaction,
         updated_at
       )
       VALUES (1, $1, $2, $3, $4, $5, $6, NOW())
       ON CONFLICT (id) DO UPDATE SET
         store_name = EXCLUDED.store_name,
         whatsapp_number = EXCLUDED.whatsapp_number,
         store_address = EXCLUDED.store_address,
         store_description = EXCLUDED.store_description,
         notify_low_stock = EXCLUDED.notify_low_stock,
         notify_new_transaction = EXCLUDED.notify_new_transaction,
         updated_at = NOW()
       RETURNING ${SETTINGS_COLUMNS}`,
      [
        storeName,
        whatsappNumber ?? '',
        storeAddress ?? '',
        storeDescription ?? '',
        Boolean(notifyLowStock),
        Boolean(notifyNewTransaction),
      ],
    );

    return ok(res, 'Pengaturan toko berhasil disimpan', rows[0]);
  });
}

const router = express.Router();
router.get('/', getSettingsHandler());
router.put('/', validate(updateSettingsSchema, 'body'), updateSettingsHandler());

export default router;
