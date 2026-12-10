import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_STORE_SETTINGS,
  getPublicSettingsHandler,
  getSettingsHandler,
  updateSettingsHandler,
} from '../src/settings.js';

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

test('getSettingsHandler menginisialisasi baris default dan mengembalikan pengaturan toko', async () => {
  const queries = [];
  const row = { ...DEFAULT_STORE_SETTINGS, updated_at: '2026-12-10T07:00:00.000Z' };
  const mockDb = {
    async query(sql) {
      queries.push(sql);
      if (sql.includes('SELECT')) {
        return { rows: [row] };
      }
      return { rows: [] };
    },
  };

  const res = createResponse();
  await getSettingsHandler(mockDb)({}, res, (err) => {
    throw err;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.data.store_name, 'Silungkang Music & Sports');
  assert.equal(queries.length, 2);
});

test('updateSettingsHandler menyimpan profil toko & preferensi notifikasi dengan upsert', async () => {
  const mockDb = {
    async query(_sql, params) {
      return {
        rows: [
          {
            store_name: params[0],
            whatsapp_number: params[1],
            store_address: params[2],
            store_description: params[3],
            notify_low_stock: params[4],
            notify_new_transaction: params[5],
            updated_at: '2026-12-10T07:05:00.000Z',
          },
        ],
      };
    },
  };

  const res = createResponse();
  await updateSettingsHandler(mockDb)(
    {
      body: {
        store_name: 'Silungkang Musik Padang',
        whatsapp_number: '081234567890',
        store_address: 'Jl. Silungkang No. 12, Padang',
        store_description: 'Toko alat musik dan perlengkapan audio',
        notify_low_stock: false,
        notify_new_transaction: true,
      },
    },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.data.store_name, 'Silungkang Musik Padang');
  assert.equal(res.body.data.whatsapp_number, '081234567890');
  assert.equal(res.body.data.notify_low_stock, false);
  assert.equal(res.body.data.notify_new_transaction, true);
});

test('getPublicSettingsHandler hanya mengembalikan profil publik & fallback ke default bila kosong', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('SELECT')) {
        return {
          rows: [
            {
              store_name: 'Silungkang Music & Sports',
              whatsapp_number: '',
              store_address: 'Jl. Khatib Sulaiman No. 88',
              store_description: '',
              notify_low_stock: false,
              updated_at: '2026-12-10T07:10:00.000Z',
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const res = createResponse();
  await getPublicSettingsHandler(mockDb)({}, res, (err) => {
    throw err;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.data.store_name, 'Silungkang Music & Sports');
  assert.equal(res.body.data.whatsapp_number, DEFAULT_STORE_SETTINGS.whatsapp_number);
  assert.equal(res.body.data.store_address, 'Jl. Khatib Sulaiman No. 88');
  assert.equal(res.body.data.store_description, DEFAULT_STORE_SETTINGS.store_description);
  assert.equal('notify_low_stock' in res.body.data, false);
  assert.equal('notify_new_transaction' in res.body.data, false);
});
