import { randomBytes } from 'node:crypto';
import express from 'express';
import { invalidateAnalyticsCache } from './analytics.js';
import pool from './db.js';
import { fail, ok, run, validate } from './middleware.js';
import {
  createPaymentSchema,
  createTransactionSchema,
  transactionParamSchema,
  transactionQuerySchema,
} from './schemas.js';

const router = express.Router();

function makeTransactionId() {
  const today = new Date().toISOString().slice(0, 10).replaceAll('-', '');
  return `TRX-${today}-${randomBytes(6).toString('hex')}`;
}

function getStockStatus(stock, minimum) {
  if (stock === 0) return 'Habis';
  if (stock <= minimum) return 'Menipis';
  return 'Tersedia';
}

function formatTransaction(row) {
  return {
    ...row,
    qty_terjual: Number(row.qty_terjual),
    harga_satuan: Number(row.harga_satuan),
    uang_masuk: Number(row.uang_masuk),
    uang_keluar: Number(row.uang_keluar),
  };
}

export function createTransactionHandler(database = pool) {
  return run(async (req, res) => {
    const sale = req.body;
    const client = await database.connect();

    try {
      await client.query('BEGIN');
      const { rows: products } = await client.query(
        'SELECT product_id, harga_jual_standar, stok_tersedia, stok_minimum FROM products WHERE product_id = $1 FOR UPDATE',
        [sale.product_id],
      );

      if (products.length === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, `Produk ${sale.product_id} tidak ditemukan`);
      }

      const product = products[0];
      const stockBefore = Number(product.stok_tersedia);
      const quantity = Number(sale.qty_terjual);
      if (quantity > stockBefore) {
        await client.query('ROLLBACK');
        return fail(
          res,
          409,
          `Stok produk ${sale.product_id} tidak mencukupi. Sisa stok tersedia: ${stockBefore} unit, diminta: ${quantity} unit.`,
        );
      }

      const unitPrice = sale.harga_satuan ?? Number(product.harga_jual_standar);
      const paymentStatus = sale.status_pembayaran;
      const amountPaid = sale.uang_masuk
        ?? (paymentStatus === 'Lunas' ? quantity * unitPrice : 0);
      const transactionId = sale.transaction_id || makeTransactionId();
      const { rows: transactions } = await client.query(
        `INSERT INTO transactions (
          transaction_id, tanggal, product_id, qty_terjual, harga_satuan,
          uang_masuk, uang_keluar, metode_bayar, status_pembayaran,
          customer_name, customer_whatsapp, due_date, notes
        ) VALUES (
          $1, COALESCE($2, CURRENT_DATE), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
        ) RETURNING
          transaction_id,
          TO_CHAR(tanggal, 'YYYY-MM-DD') AS tanggal,
          product_id,
          qty_terjual,
          harga_satuan,
          uang_masuk,
          uang_keluar,
          metode_bayar,
          status_pembayaran,
          customer_name,
          customer_whatsapp,
          TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
          notes,
          created_at`,
        [
          transactionId,
          sale.tanggal ?? null,
          sale.product_id,
          quantity,
          unitPrice,
          amountPaid,
          sale.uang_keluar,
          sale.metode_bayar,
          paymentStatus,
          sale.customer_name ?? null,
          sale.customer_whatsapp ?? null,
          sale.due_date ?? null,
          sale.notes ?? null,
        ],
      );

      const stockAfter = stockBefore - quantity;
      await client.query(
        'UPDATE products SET stok_tersedia = $1, updated_at = NOW() WHERE product_id = $2',
        [stockAfter, sale.product_id],
      );
      await client.query(
        `INSERT INTO stock_movements (product_id, jenis, jumlah, stok_sesudah, keterangan)
         VALUES ($1, 'keluar', $2, $3, $4)`,
        [sale.product_id, quantity, stockAfter, `Penjualan ${transactionId}`],
      );

      await client.query('COMMIT');
      invalidateAnalyticsCache();
      return ok(res, 'Transaksi berhasil dicatat dan stok produk diperbarui', {
        transaction: formatTransaction(transactions[0]),
        updated_product: {
          product_id: sale.product_id,
          stok_sebelum: stockBefore,
          stok_sesudah: stockAfter,
          status_stok: getStockStatus(stockAfter, Number(product.stok_minimum)),
        },
      }, undefined, 201);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}

export function listTransactionsHandler(database = pool) {
  return run(async (req, res) => {
    const {
      search,
      product_id: productId,
      metode_bayar: metodeBayar,
      status_pembayaran: statusPembayaran,
      start_date: startDate,
      end_date: endDate,
      page,
      limit,
    } = req.query;

    const conditions = [];
    const values = [];

    if (search) {
      values.push(`%${search}%`);
      const idx = values.length;
      conditions.push(
        `(t.transaction_id ILIKE $${idx} OR t.product_id ILIKE $${idx} OR p.nama_produk_standar ILIKE $${idx} OR COALESCE(t.customer_name, '') ILIKE $${idx})`,
      );
    }
    if (productId) {
      values.push(productId);
      conditions.push(`t.product_id = $${values.length}`);
    }
    if (metodeBayar) {
      values.push(metodeBayar);
      conditions.push(`t.metode_bayar = $${values.length}`);
    }
    if (statusPembayaran) {
      values.push(statusPembayaran);
      conditions.push(`t.status_pembayaran = $${values.length}`);
    }
    if (startDate) {
      values.push(startDate);
      conditions.push(`t.tanggal >= $${values.length}`);
    }
    if (endDate) {
      values.push(endDate);
      conditions.push(`t.tanggal <= $${values.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countQuery = `
      SELECT COUNT(*)::int AS total
      FROM transactions t
      JOIN products p ON p.product_id = t.product_id
      ${whereClause}
    `;
    const { rows: countRows } = await database.query(countQuery, values);
    const total = countRows[0]?.total || 0;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;

    const dataValues = [...values, limit, offset];
    const listQuery = `
      SELECT
        t.*,
        TO_CHAR(t.tanggal, 'YYYY-MM-DD') AS tanggal,
        CASE WHEN t.due_date IS NOT NULL THEN TO_CHAR(t.due_date, 'YYYY-MM-DD') ELSE NULL END AS due_date,
        p.nama_produk_standar,
        p.kategori,
        p.satuan
      FROM transactions t
      JOIN products p ON p.product_id = t.product_id
      ${whereClause}
      ORDER BY t.tanggal DESC, t.created_at DESC
      LIMIT $${dataValues.length - 1} OFFSET $${dataValues.length}
    `;
    const { rows } = await database.query(listQuery, dataValues);

    return ok(
      res,
      'Riwayat transaksi berhasil diambil',
      rows.map(formatTransaction),
      { page, limit, total, total_pages: totalPages },
    );
  });
}

export function getTransactionByIdHandler(database = pool) {
  return run(async (req, res) => {
    const { transaction_id: transactionId } = req.params;
    const { rows } = await database.query(
      `SELECT
        t.*,
        TO_CHAR(t.tanggal, 'YYYY-MM-DD') AS tanggal,
        CASE WHEN t.due_date IS NOT NULL THEN TO_CHAR(t.due_date, 'YYYY-MM-DD') ELSE NULL END AS due_date,
        p.nama_produk_standar,
        p.kategori,
        p.satuan
      FROM transactions t
      JOIN products p ON p.product_id = t.product_id
      WHERE t.transaction_id = $1`,
      [transactionId],
    );

    if (rows.length === 0) {
      return fail(res, 404, `Transaksi ${transactionId} tidak ditemukan`);
    }

    const { rows: payments } = await database.query(
      `SELECT
        id, transaction_id, jumlah_bayar, metode_bayar,
        TO_CHAR(tanggal_bayar, 'YYYY-MM-DD') AS tanggal_bayar,
        notes, created_at
      FROM transaction_payments
      WHERE transaction_id = $1
      ORDER BY created_at DESC`,
      [transactionId],
    );

    return ok(res, 'Detail transaksi berhasil diambil', {
      ...formatTransaction(rows[0]),
      payments: payments.map((pay) => ({
        ...pay,
        jumlah_bayar: Number(pay.jumlah_bayar),
      })),
    });
  });
}

export function createPaymentHandler(database = pool) {
  return run(async (req, res) => {
    const { transaction_id: transactionId } = req.params;
    const payment = req.body;
    const client = await database.connect();

    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        'SELECT * FROM transactions WHERE transaction_id = $1 FOR UPDATE',
        [transactionId],
      );

      if (rows.length === 0) {
        await client.query('ROLLBACK');
        return fail(res, 404, `Transaksi ${transactionId} tidak ditemukan`);
      }

      const trx = rows[0];
      if (trx.status_pembayaran === 'Lunas') {
        await client.query('ROLLBACK');
        return fail(
          res,
          409,
          `Transaksi ${transactionId} sudah berstatus Lunas dan tidak dapat menerima pembayaran baru.`,
        );
      }

      const totalHarga = Number(trx.harga_satuan) * Number(trx.qty_terjual);
      const sudahDibayar = Number(trx.uang_masuk);
      const sisaSebelum = Math.max(0, totalHarga - sudahDibayar);
      const jumlahBayar = Number(payment.jumlah_bayar);

      if (jumlahBayar > sisaSebelum) {
        await client.query('ROLLBACK');
        return fail(
          res,
          400,
          `Nominal pembayaran (${jumlahBayar}) melebihi sisa tagihan (${sisaSebelum}).`,
        );
      }

      const totalDibayar = sudahDibayar + jumlahBayar;
      const sisaTagihan = Math.max(0, totalHarga - totalDibayar);
      const newStatus = sisaTagihan === 0 ? 'Lunas' : 'DP';

      await client.query(
        `INSERT INTO transaction_payments (transaction_id, jumlah_bayar, metode_bayar, tanggal_bayar, notes)
         VALUES ($1, $2, $3, COALESCE($4, CURRENT_DATE), $5)`,
        [
          transactionId,
          jumlahBayar,
          payment.metode_bayar,
          payment.tanggal_bayar ?? null,
          payment.notes ?? null,
        ],
      );

      await client.query(
        `UPDATE transactions
         SET uang_masuk = $1, status_pembayaran = $2, updated_at = NOW()
         WHERE transaction_id = $3`,
        [totalDibayar, newStatus, transactionId],
      );

      await client.query('COMMIT');
      const msg = newStatus === 'Lunas'
        ? 'Cicilan berhasil dicatat. Transaksi sudah lunas.'
        : 'Cicilan berhasil dicatat.';

      return ok(res, msg, {
        transaction_id: transactionId,
        total_harga: totalHarga,
        total_dibayar: totalDibayar,
        sisa_tagihan: sisaTagihan,
        status_pembayaran: newStatus,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  });
}

router.get('/', validate(transactionQuerySchema, 'query'), listTransactionsHandler());
router.get('/:transaction_id', validate(transactionParamSchema, 'params'), getTransactionByIdHandler());
router.post('/', validate(createTransactionSchema, 'body'), createTransactionHandler());
router.post(
  '/:transaction_id/payments',
  validate(transactionParamSchema, 'params'),
  validate(createPaymentSchema, 'body'),
  createPaymentHandler(),
);

export default router;
