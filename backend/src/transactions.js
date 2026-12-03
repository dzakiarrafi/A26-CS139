import { randomBytes } from 'node:crypto';
import express from 'express';
import pool from './db.js';
import { fail, ok, run, validate } from './middleware.js';
import { createTransactionSchema } from './schemas.js';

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
      const transactionId = makeTransactionId();
      const { rows: transactions } = await client.query(
        `INSERT INTO transactions (
          transaction_id, tanggal, product_id, qty_terjual, harga_satuan,
          uang_masuk, uang_keluar, metode_bayar, status_pembayaran,
          customer_name, customer_whatsapp, due_date, notes
        ) VALUES (
          $1, COALESCE($2, CURRENT_DATE), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13
        ) RETURNING *`,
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

router.post('/', validate(createTransactionSchema, 'body'), createTransactionHandler());

export default router;
