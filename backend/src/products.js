import express from 'express';
import { invalidateAnalyticsCache } from './analytics.js';
import { requireAuth } from './auth.js';
import pool from './db.js';
import { fail, ok, run, validate } from './middleware.js';
import {
  createProductSchema,
  patchProductSchema,
  productParamSchema,
  productQuerySchema,
  stockMovementQuerySchema,
  updateProductSchema,
} from './schemas.js';

const router = express.Router();
const WA_NUMBER = process.env.WA_NUMBER || '6285159785585';

const SORT_COLUMNS = {
  product_id: 'product_id',
  nama_produk_standar: 'nama_produk_standar',
  harga_jual_standar: 'harga_jual_standar',
  stok_tersedia: 'stok_tersedia',
};

function computeStockStatus(stokTersedia, stokMinimum) {
  if (stokTersedia === 0) return 'Habis';
  if (stokTersedia <= stokMinimum) return 'Menipis';
  return 'Tersedia';
}

function formatProduct(row, includeWhatsapp = false) {
  const formatted = {
    product_id: row.product_id,
    nama_produk_standar: row.nama_produk_standar,
    alias_utama_buku: row.alias_utama_buku,
    kategori: row.kategori,
    satuan: row.satuan,
    harga_jual_standar: Number(row.harga_jual_standar),
    stok_tersedia: Number(row.stok_tersedia),
    stok_minimum: Number(row.stok_minimum),
    status_stok: computeStockStatus(Number(row.stok_tersedia), Number(row.stok_minimum)),
    lokasi_rak: row.lokasi_rak,
    deskripsi: row.deskripsi,
    sumber_data: row.sumber_data,
    image_url: row.image_url,
    is_featured: Boolean(row.is_featured),
    is_archived: Boolean(row.is_archived),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };

  if (includeWhatsapp) {
    const text = encodeURIComponent(
      `Halo Silungkang Musik, saya ingin tanya produk ${row.nama_produk_standar} (${row.product_id})`,
    );
    formatted.whatsapp_url = `https://wa.me/${WA_NUMBER}?text=${text}`;
  }

  return formatted;
}

async function generateNextProductId(client) {
  const { rows } = await client.query(
    `SELECT COALESCE(MAX(CAST(SUBSTRING(product_id FROM 5) AS INTEGER)), 0) AS max_num
     FROM products
     WHERE product_id ~ '^PRD-[0-9]+$'`,
  );
  const nextNum = Number(rows[0].max_num) + 1;
  return `PRD-${String(nextNum).padStart(3, '0')}`;
}

async function recordStockMovement(client, productId, oldStock, newStock, keterangan) {
  if (oldStock === newStock) return;
  const diff = newStock - oldStock;
  const jenis = diff > 0 ? 'masuk' : 'penyesuaian';
  const defaultNote = diff > 0
    ? `Penambahan stok (+${diff})`
    : `Penyesuaian stok (${diff})`;

  await client.query(
    `INSERT INTO stock_movements (product_id, jenis, jumlah, stok_sesudah, keterangan)
     VALUES ($1, $2, $3, $4, $5)`,
    [productId, jenis, Math.abs(diff), newStock, keterangan || defaultNote],
  );
}

// GET /api/v1/products
router.get('/', validate(productQuerySchema, 'query'), run(async (req, res) => {
  const {
    search,
    kategori,
    status_stok: statusStok,
    is_featured: isFeatured,
    is_archived: isArchived,
    sort_by: sortBy,
    order,
    page,
    limit,
  } = req.query;

  const conditions = [];
  const params = [];

  if (isArchived !== undefined) {
    params.push(isArchived);
    conditions.push(`is_archived = $${params.length}`);
  } else {
    conditions.push('is_archived = FALSE');
  }

  if (search) {
    params.push(`%${search}%`);
    conditions.push(
      `(nama_produk_standar ILIKE $${params.length} OR COALESCE(alias_utama_buku, '') ILIKE $${params.length} OR product_id ILIKE $${params.length})`,
    );
  }

  if (kategori) {
    if (kategori === 'Audio') {
      conditions.push("kategori IN ('Speaker', 'Kabel & Konektor')");
    } else if (kategori === 'Aksesoris') {
      conditions.push("kategori = 'Aksesoris & Part'");
    } else {
      params.push(kategori);
      conditions.push(`kategori = $${params.length}`);
    }
  }

  if (statusStok === 'Habis') {
    conditions.push('stok_tersedia = 0');
  } else if (statusStok === 'Menipis') {
    conditions.push('stok_tersedia > 0 AND stok_tersedia <= stok_minimum');
  } else if (statusStok === 'Tersedia') {
    conditions.push('stok_tersedia > stok_minimum');
  }

  if (isFeatured !== undefined) {
    params.push(isFeatured);
    conditions.push(`is_featured = $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sortCol = SORT_COLUMNS[sortBy] || 'product_id';
  const sortDir = order === 'desc' ? 'DESC' : 'ASC';
  const offset = (page - 1) * limit;

  const countResult = await pool.query(`SELECT COUNT(*)::INTEGER AS total FROM products ${whereClause}`, params);
  const total = countResult.rows[0].total;

  const dataParams = [...params, limit, offset];
  const { rows } = await pool.query(
    `SELECT * FROM products ${whereClause} ORDER BY ${sortCol} ${sortDir}, product_id ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    dataParams,
  );

  return ok(
    res,
    'Daftar produk berhasil diambil',
    rows.map((r) => formatProduct(r, false)),
    {
      page,
      limit,
      total,
      total_pages: Math.ceil(total / limit) || 1,
    },
  );
}));

// GET /api/v1/products/:product_id
router.get('/:product_id', validate(productParamSchema, 'params'), run(async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM products WHERE product_id = $1', [req.params.product_id]);
  if (rows.length === 0) return fail(res, 404, `Produk ${req.params.product_id} tidak ditemukan`);
  return ok(res, 'Detail produk berhasil diambil', formatProduct(rows[0], true));
}));

// GET /api/v1/products/:product_id/stock-movements
router.get(
  '/:product_id/stock-movements',
  requireAuth(),
  validate(productParamSchema, 'params'),
  validate(stockMovementQuerySchema, 'query'),
  run(async (req, res) => {
    const { product_id: productId } = req.params;
    const { jenis, start_date: startDate, end_date: endDate, page, limit } = req.query;

    const prodRes = await pool.query(
      'SELECT product_id, nama_produk_standar, stok_tersedia FROM products WHERE product_id = $1',
      [productId],
    );
    if (prodRes.rows.length === 0) return fail(res, 404, `Produk ${productId} tidak ditemukan`);

    const conditions = ['product_id = $1'];
    const params = [productId];

    if (jenis) {
      params.push(jenis);
      conditions.push(`jenis = $${params.length}`);
    }
    if (startDate) {
      params.push(startDate);
      conditions.push(`tanggal >= $${params.length}`);
    }
    if (endDate) {
      params.push(endDate);
      conditions.push(`tanggal <= $${params.length}`);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = (page - 1) * limit;

    const countRes = await pool.query(`SELECT COUNT(*)::INTEGER AS total FROM stock_movements ${whereClause}`, params);
    const total = countRes.rows[0].total;

    const { rows } = await pool.query(
      `SELECT id, TO_CHAR(tanggal, 'YYYY-MM-DD') AS tanggal, jenis, jumlah, stok_sesudah, keterangan, created_at
       FROM stock_movements ${whereClause}
       ORDER BY created_at DESC, id DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    const product = prodRes.rows[0];
    return ok(
      res,
      'Riwayat stok berhasil diambil',
      {
        product_id: product.product_id,
        nama_produk_standar: product.nama_produk_standar,
        stok_tersedia: Number(product.stok_tersedia),
        movements: rows,
      },
      {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit) || 1,
      },
    );
  }),
);

// POST /api/v1/products
router.post('/', requireAuth(), validate(createProductSchema, 'body'), run(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize ID allocation until this insert commits.
    await client.query('SELECT pg_advisory_xact_lock(260139, 26)');
    const productId = req.body.product_id || (await generateNextProductId(client));

    const { rows } = await client.query(
      `INSERT INTO products (
        product_id, nama_produk_standar, alias_utama_buku, kategori, satuan,
        harga_jual_standar, stok_tersedia, stok_minimum, lokasi_rak, deskripsi,
        sumber_data, image_url, is_featured, is_archived
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *`,
      [
        productId,
        req.body.nama_produk_standar,
        req.body.alias_utama_buku || null,
        req.body.kategori,
        req.body.satuan,
        req.body.harga_jual_standar,
        req.body.stok_tersedia,
        req.body.stok_minimum,
        req.body.lokasi_rak || null,
        req.body.deskripsi || null,
        req.body.sumber_data,
        req.body.image_url || null,
        req.body.is_featured,
        req.body.is_archived,
      ],
    );

    if (req.body.stok_tersedia > 0) {
      await client.query(
        `INSERT INTO stock_movements (product_id, jenis, jumlah, stok_sesudah, keterangan)
         VALUES ($1, 'masuk', $2, $3, 'Stok awal produk baru')`,
        [productId, req.body.stok_tersedia, req.body.stok_tersedia],
      );
    }

    await client.query('COMMIT');
    invalidateAnalyticsCache();
    return ok(res, 'Produk berhasil ditambahkan', formatProduct(rows[0], false), undefined, 201);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}));

// PUT /api/v1/products/:product_id
router.put(
  '/:product_id',
  requireAuth(),
  validate(productParamSchema, 'params'),
  validate(updateProductSchema, 'body'),
  run(async (req, res) => {
    const { product_id: productId } = req.params;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query('SELECT * FROM products WHERE product_id = $1 FOR UPDATE', [productId]);
      if (existing.rows.length === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, `Produk ${productId} tidak ditemukan`);
      }

      const oldStock = Number(existing.rows[0].stok_tersedia);
      if (req.body.expected_stok !== undefined && req.body.expected_stok !== oldStock) {
        await client.query('ROLLBACK');
        return fail(res, 409, 'Stok telah berubah. Muat ulang daftar produk sebelum menyimpan kembali.');
      }
      const { rows } = await client.query(
        `UPDATE products SET
          nama_produk_standar = $1,
          alias_utama_buku = $2,
          kategori = $3,
          satuan = $4,
          harga_jual_standar = $5,
          stok_tersedia = $6,
          stok_minimum = $7,
          lokasi_rak = $8,
          deskripsi = $9,
          image_url = $10,
          is_featured = COALESCE($11, is_featured),
          is_archived = COALESCE($12, is_archived),
          updated_at = NOW()
        WHERE product_id = $13
        RETURNING *`,
        [
          req.body.nama_produk_standar,
          req.body.alias_utama_buku ?? null,
          req.body.kategori,
          req.body.satuan,
          req.body.harga_jual_standar,
          req.body.stok_tersedia,
          req.body.stok_minimum,
          req.body.lokasi_rak ?? null,
          req.body.deskripsi ?? null,
          req.body.image_url ?? null,
          req.body.is_featured,
          req.body.is_archived,
          productId,
        ],
      );

      await recordStockMovement(client, productId, oldStock, Number(req.body.stok_tersedia), req.body.keterangan);
      await client.query('COMMIT');
      invalidateAnalyticsCache();
      return ok(res, 'Produk berhasil diperbarui', formatProduct(rows[0], false));
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

// PATCH /api/v1/products/:product_id
router.patch(
  '/:product_id',
  requireAuth(),
  validate(productParamSchema, 'params'),
  validate(patchProductSchema, 'body'),
  run(async (req, res) => {
    const { product_id: productId } = req.params;
    const { keterangan, expected_stok: expectedStock, ...fields } = req.body;
    const keys = Object.keys(fields);
    if (keys.length === 0) return fail(res, 400, 'Minimal satu field produk harus dikirim');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const existing = await client.query('SELECT * FROM products WHERE product_id = $1 FOR UPDATE', [productId]);
      if (existing.rows.length === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, `Produk ${productId} tidak ditemukan`);
      }

      const oldStock = Number(existing.rows[0].stok_tersedia);
      if (expectedStock !== undefined && expectedStock !== oldStock) {
        await client.query('ROLLBACK');
        return fail(res, 409, 'Stok telah berubah. Muat ulang daftar produk sebelum menyimpan kembali.');
      }
      const assignments = keys.map((key, idx) => `${key} = $${idx + 1}`);
      assignments.push('updated_at = NOW()');

      const { rows } = await client.query(
        `UPDATE products SET ${assignments.join(', ')} WHERE product_id = $${keys.length + 1} RETURNING *`,
        [...keys.map((k) => fields[k]), productId],
      );

      if (fields.stok_tersedia !== undefined) {
        await recordStockMovement(client, productId, oldStock, Number(fields.stok_tersedia), keterangan);
      }

      await client.query('COMMIT');
      invalidateAnalyticsCache();
      return ok(res, 'Produk berhasil diperbarui', formatProduct(rows[0], false));
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

// DELETE /api/v1/products/:product_id
router.delete('/:product_id', requireAuth(), validate(productParamSchema, 'params'), run(async (req, res) => {
  const { product_id: productId } = req.params;

  try {
    const result = await pool.query('DELETE FROM products WHERE product_id = $1 RETURNING product_id', [productId]);
    if (result.rowCount === 0) return fail(res, 404, `Produk ${productId} tidak ditemukan`);
    invalidateAnalyticsCache();
    return ok(res, `Produk ${productId} berhasil dihapus`, { product_id: productId });
  } catch (error) {
    // Jika produk sudah terikat transaksi (FK 23503), lakukan soft-delete (arsipkan)
    if (error.code === '23503') {
      await pool.query('UPDATE products SET is_archived = TRUE, updated_at = NOW() WHERE product_id = $1', [productId]);
      invalidateAnalyticsCache();
      return ok(
        res,
        `Produk ${productId} diarsipkan karena sudah memiliki riwayat transaksi`,
        { product_id: productId, is_archived: true },
      );
    }
    throw error;
  }
}));

export default router;
