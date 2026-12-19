import test from 'node:test';
import assert from 'node:assert/strict';
import { createTransactionHandler } from '../src/transactions.js';
import { createTransactionSchema } from '../src/schemas.js';

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function createDatabase(stock) {
  const queries = [];
  const database = {
    async connect() {
      return {
        async query(sql, params = []) {
          queries.push({ sql, params });
          if (sql.includes('FROM products')) {
            return {
              rows: [{
                product_id: 'PRD-001',
                harga_jual_standar: 1000000,
                stok_tersedia: stock,
                stok_minimum: 1,
              }],
            };
          }
          if (sql.includes('INSERT INTO transactions')) {
            return {
              rows: [{
                transaction_id: params[0],
                tanggal: '2026-12-03',
                product_id: params[2],
                qty_terjual: params[3],
                harga_satuan: params[4],
                uang_masuk: params[5],
                uang_keluar: params[6],
                metode_bayar: params[7],
                status_pembayaran: params[8],
              }],
            };
          }
          return { rows: [] };
        },
        release() {},
      };
    },
  };
  return { database, queries };
}

const validSale = {
  product_id: 'PRD-001',
  qty_terjual: 2,
  metode_bayar: 'Tunai',
  status_pembayaran: 'Lunas',
  uang_keluar: 0,
};

test('transaksi valid memotong stok 5 menjadi 3 secara atomik', async () => {
  const { database, queries } = createDatabase(5);
  const response = createResponse();

  await createTransactionHandler(database)({ body: validSale }, response, (error) => {
    throw error;
  });

  assert.equal(response.statusCode, 201);
  assert.equal(response.body.status, 'success');
  assert.equal(response.body.data.updated_product.stok_sebelum, 5);
  assert.equal(response.body.data.updated_product.stok_sesudah, 3);
  assert.equal(response.body.data.transaction.uang_masuk, 2000000);
  assert.ok(queries.some(({ sql, params }) => (
    sql.includes('UPDATE products') && params[0] === 3 && params[1] === 'PRD-001'
  )));
  assert.ok(queries.some(({ sql, params }) => (
    sql.includes('INSERT INTO stock_movements')
      && sql.includes("'keluar'")
      && params[1] === 2
      && params[2] === 3
  )));
  assert.equal(queries.at(-1).sql, 'COMMIT');
});

test('transaksi melebihi sisa stok ditolak tanpa insert atau update stok', async () => {
  const { database, queries } = createDatabase(3);
  const response = createResponse();

  await createTransactionHandler(database)(
    { body: { ...validSale, qty_terjual: 4 } },
    response,
    (error) => {
      throw error;
    },
  );

  assert.equal(response.statusCode, 409);
  assert.match(response.body.message, /Sisa stok tersedia: 3 unit, diminta: 4 unit/);
  assert.equal(queries.some(({ sql }) => sql.includes('INSERT INTO transactions')), false);
  assert.equal(queries.some(({ sql }) => sql.includes('UPDATE products')), false);
  assert.equal(queries.at(-1).sql, 'ROLLBACK');
});

test('validasi menolak body kosong dan kuantitas nol', () => {
  const empty = createTransactionSchema.validate({}, { abortEarly: false });
  const zeroQuantity = createTransactionSchema.validate(
    { ...validSale, qty_terjual: 0 },
    { abortEarly: false },
  );
  const unpaidWithoutAmount = createTransactionSchema.validate({
    ...validSale,
    status_pembayaran: 'Belum Bayar',
    due_date: '2026-12-10',
  });

  assert.ok(empty.error);
  assert.ok(empty.error.details.some(({ path }) => path.includes('product_id')));
  assert.ok(empty.error.details.some(({ path }) => path.includes('qty_terjual')));
  assert.ok(zeroQuantity.error);
  assert.equal(zeroQuantity.error.details[0].path[0], 'qty_terjual');
  assert.ok(unpaidWithoutAmount.error);
  assert.match(unpaidWithoutAmount.error.message, /"uang_masuk" wajib diisi/);
});

test('validasi menolak tanggal kalender invalid (2026-02-30) dan menerima transaction_id opsional', () => {
  const invalidDate = createTransactionSchema.validate(
    { ...validSale, tanggal: '2026-02-30' },
    { abortEarly: false },
  );
  const validWithId = createTransactionSchema.validate(
    { ...validSale, transaction_id: 'TRX-QA-RETRY-001', tanggal: '2026-12-19' },
    { abortEarly: false },
  );

  assert.ok(invalidDate.error);
  assert.equal(invalidDate.error.details[0].path[0], 'tanggal');
  assert.equal(validWithId.error, undefined);
  assert.equal(validWithId.value.transaction_id, 'TRX-QA-RETRY-001');
  assert.equal(validWithId.value.tanggal, '2026-12-19');
});

test('retry transaction_id duplikat melakukan rollback tanpa memotong stok kedua kali', async () => {
  const queries = [];
  const database = {
    async connect() {
      return {
        async query(sql, params = []) {
          queries.push({ sql, params });
          if (sql.includes('FROM products')) {
            return {
              rows: [{
                product_id: 'PRD-001',
                harga_jual_standar: 1000000,
                stok_tersedia: 3,
                stok_minimum: 1,
              }],
            };
          }
          if (sql.includes('INSERT INTO transactions')) {
            const err = new Error('duplicate key value violates unique constraint');
            err.code = '23505';
            throw err;
          }
          return { rows: [] };
        },
        release() {},
      };
    },
  };
  const response = createResponse();
  let forwardedError = null;

  await createTransactionHandler(database)(
    { body: { ...validSale, transaction_id: 'TRX-QA-RETRY-001' } },
    response,
    (error) => {
      forwardedError = error;
    },
  );

  assert.equal(forwardedError?.code, '23505');
  assert.equal(queries.some(({ sql }) => sql.includes('UPDATE products')), false);
  assert.equal(queries.at(-1).sql, 'ROLLBACK');
});
