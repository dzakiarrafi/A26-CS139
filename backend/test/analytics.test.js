import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSkuMlFeatures,
  getAnalyticsSummaryHandler,
  getRestockPrioritiesHandler,
  importCsvHandler,
} from '../src/analytics.js';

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

test('getAnalyticsSummaryHandler menghitung KPI, tren, kategori, dan persentase pembayaran', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('SUM(t.uang_masuk)') && !sql.includes('GROUP BY')) {
        return { rows: [{ total_omzet: 1000000, total_transaksi: 4, total_unit_terjual: 6 }] };
      }
      if (sql.includes('FROM products') && !sql.includes('JOIN')) {
        return { rows: [{ total_sku_aktif: 18, jumlah_sku_stok_kritis: 3 }] };
      }
      if (sql.includes('GROUP BY p.kategori')) {
        return {
          rows: [{ kategori: 'Speaker', total_omzet: 1000000, total_unit: 6, jumlah_transaksi: 4 }],
        };
      }
      if (sql.includes('GROUP BY TO_CHAR')) {
        return {
          rows: [{ bulan: '2026-11', total_omzet: 1000000, total_unit: 6, jumlah_transaksi: 4 }],
        };
      }
      if (sql.includes('GROUP BY t.metode_bayar')) {
        return {
          rows: [
            { metode: 'Tunai', jumlah_transaksi: 3 },
            { metode: 'Transfer Mandiri', jumlah_transaksi: 1 },
          ],
        };
      }
      if (sql.includes('GROUP BY t.status_pembayaran')) {
        return {
          rows: [
            { status: 'Lunas', jumlah_transaksi: 3 },
            { status: 'DP', jumlah_transaksi: 1 },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const res = createResponse();
  await getAnalyticsSummaryHandler(mockDb)({ query: {} }, res, (err) => {
    throw err;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'success');
  assert.equal(res.body.data.kpi.total_omzet, 1000000);
  assert.equal(res.body.data.kpi.total_sku_aktif, 18);
  assert.equal(res.body.data.by_category[0].kategori, 'Speaker');
  assert.equal(res.body.data.monthly_trend[0].bulan, '2026-11');
  assert.equal(res.body.data.payment_breakdown.metode_bayar[0].persentase, 75);
  assert.equal(res.body.data.payment_breakdown.status_pembayaran[1].persentase, 25);
});

test('getRestockPrioritiesHandler memanggil ML API dengan 12 fitur dan memetakan hasilnya', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products') && !sql.includes('JOIN')) {
        return {
          rows: [
            {
              product_id: 'PRD-016',
              nama_produk_standar: 'Spull Speaker',
              kategori: 'Aksesoris & Part',
              satuan: 'Pcs',
              lokasi_rak: 'Rak-B1',
              harga_jual_standar: 80000,
              stok_tersedia: 2,
              stok_minimum: 5,
            },
          ],
        };
      }
      if (sql.includes('FROM transactions t')) {
        return {
          rows: [
            { product_id: 'PRD-016', minggu: '2026-11-02', qty_mingguan: 4, frekuensi_mingguan: 10 },
            { product_id: 'PRD-016', minggu: '2026-11-09', qty_mingguan: 6, frekuensi_mingguan: 12 },
            { product_id: 'PRD-016', minggu: '2026-11-16', qty_mingguan: 7, frekuensi_mingguan: 11 },
            { product_id: 'PRD-016', minggu: '2026-11-23', qty_mingguan: 5, frekuensi_mingguan: 14 },
          ],
        };
      }
      return { rows: [] };
    },
  };

  let capturedItems = null;
  const mockMlFetcher = async (items) => {
    capturedItems = items;
    return new Map([
      [
        'PRD-016',
        {
          prioritas_restock: 'Tinggi',
          probabilitas: { Tinggi: 92.5, Sedang: 6.0, Rendah: 1.5 },
        },
      ],
    ]);
  };

  const res = createResponse();
  await getRestockPrioritiesHandler(mockDb, mockMlFetcher)(
    { query: { sort_by: 'days_of_supply', order: 'asc' } },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.meta.is_fallback, false);
  assert.equal(capturedItems.length, 1);
  assert.equal(capturedItems[0].qty_terjual_7d, 5);
  assert.equal(capturedItems[0].qty_terjual_14d, 12);
  assert.equal(capturedItems[0].qty_terjual_30d, 22);
  assert.equal(res.body.data[0].prioritas_restock, 'Tinggi');
  assert.equal(res.body.data[0].probabilitas.Tinggi, 92.5);
});

test('getRestockPrioritiesHandler fallback ke rule-based saat ML API error', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products') && !sql.includes('JOIN')) {
        return {
          rows: [
            {
              product_id: 'PRD-001',
              nama_produk_standar: 'Gitar Yamaha',
              kategori: 'Gitar',
              harga_jual_standar: 1500000,
              stok_tersedia: 1,
              stok_minimum: 2,
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const failingMlFetcher = async () => {
    throw new Error('Timeout ML API');
  };

  const res = createResponse();
  await getRestockPrioritiesHandler(mockDb, failingMlFetcher)(
    { query: { sort_by: 'days_of_supply', order: 'asc' } },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.meta.is_fallback, true);
  assert.equal(res.body.meta.model_source, 'Rule-based fallback');
  assert.equal(res.body.data[0].prioritas_restock, 'Tinggi');
});

test('importCsvHandler menolak CSV dengan kolom wajib kurang dan menerima CSV valid', async () => {
  const mockDb = {
    async query() {
      return { rows: [{ product_id: 'PRD-001' }] };
    },
    async connect() {
      return {
        async query(sql) {
          if (sql.includes('INSERT INTO transactions')) return { rowCount: 1 };
          return { rows: [] };
        },
        release() {},
      };
    },
  };

  const invalidRes = createResponse();
  await importCsvHandler(mockDb)(
    {
      file: {
        buffer: Buffer.from('transaction_id,tanggal,product_id\nTRX-1,2026-10-31,PRD-001'),
      },
    },
    invalidRes,
    (err) => {
      throw err;
    },
  );

  assert.equal(invalidRes.statusCode, 400);
  assert.match(invalidRes.body.errors[0].message, /Kolom wajib tidak ditemukan/);

  const validCsv = [
    'transaction_id,tanggal,product_id,qty_terjual,harga_satuan,uang_masuk,uang_keluar,metode_bayar,status_pembayaran',
    'TRX-TEST-001,2026-10-31,PRD-001,2,7600000.0,15200000.0,0.0,Transfer Mandiri,Lunas',
    'TRX-TEST-002,2026-10-31,PRD-001,1,7600000.0,7600000.0,0.0,Tunai,Lunas',
  ].join('\n');

  const validRes = createResponse();
  await importCsvHandler(mockDb)(
    { file: { buffer: Buffer.from(validCsv) } },
    validRes,
    (err) => {
      throw err;
    },
  );

  assert.equal(validRes.statusCode, 200);
  assert.equal(validRes.body.data.total_rows, 2);
  assert.equal(validRes.body.data.inserted_rows, 1);
  assert.equal(validRes.body.data.skipped_duplicates, 1);
});

test('buildSkuMlFeatures menyaring minggu tidak aktif dan fallback memakai proyeksi t+1', async () => {
  const products = [
    {
      product_id: 'PRD-001',
      nama_produk_standar: 'Gitar Yamaha',
      kategori: 'Gitar',
      harga_jual_standar: 1500000,
      stok_tersedia: 8,
      stok_minimum: 5,
    },
  ];
  const weeklyRows = [
    { product_id: 'PRD-001', minggu: '2026-11-16', qty_mingguan: 4, frekuensi_mingguan: 12 },
    { product_id: 'PRD-001', minggu: '2026-11-23', qty_mingguan: 4, frekuensi_mingguan: 14 },
    { product_id: 'PRD-001', minggu: '2026-11-30', qty_mingguan: 99, frekuensi_mingguan: 2 },
  ];

  const [features] = buildSkuMlFeatures(products, weeklyRows);
  assert.equal(features.qty_terjual_7d, 4);
  assert.equal(features.qty_terjual_30d, 8);

  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products') && !sql.includes('JOIN')) {
        return { rows: products };
      }
      return { rows: weeklyRows };
    },
  };

  const emptyMlRes = createResponse();
  await getRestockPrioritiesHandler(mockDb, async () => new Map())(
    { query: { sort_by: 'days_of_supply', order: 'asc' } },
    emptyMlRes,
    (err) => {
      throw err;
    },
  );
  assert.equal(emptyMlRes.body.meta.is_fallback, true);
  assert.equal(emptyMlRes.body.meta.model_source, 'Rule-based fallback');
  assert.equal(emptyMlRes.body.data[0].prioritas_restock, 'Tinggi');
});

test('getRestockPrioritiesHandler menandai fallback parsial bila ada SKU yang hilang dari respons ML', async () => {
  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products') && !sql.includes('JOIN')) {
        return {
          rows: [
            {
              product_id: 'PRD-001',
              nama_produk_standar: 'Gitar Yamaha',
              kategori: 'Gitar',
              harga_jual_standar: 1500000,
              stok_tersedia: 10,
              stok_minimum: 2,
            },
            {
              product_id: 'PRD-002',
              nama_produk_standar: 'Speaker Baretone',
              kategori: 'Speaker',
              harga_jual_standar: 2450000,
              stok_tersedia: 2,
              stok_minimum: 5,
            },
          ],
        };
      }
      return { rows: [] };
    },
  };

  const partialMlFetcher = async () => new Map([
    [
      'PRD-001',
      {
        prioritas_restock: 'Rendah',
        probabilitas: { Tinggi: 5, Sedang: 15, Rendah: 80 },
      },
    ],
  ]);

  const res = createResponse();
  await getRestockPrioritiesHandler(mockDb, partialMlFetcher)(
    { query: { sort_by: 'days_of_supply', order: 'asc' } },
    res,
    (err) => {
      throw err;
    },
  );

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.meta.is_fallback, true);
  assert.equal(res.body.meta.model_source, 'FastAPI ML (Fallback Parsial)');
  assert.equal(res.body.data.length, 2);
});

test('getRestockPrioritiesHandler menyelaraskan usulan_stok_minimum dengan avg_daily_sales Streamlit tanpa mengubah fitur ML', async () => {
  const products = [
    {
      product_id: 'PRD-016',
      nama_produk_standar: 'Spull Speaker',
      kategori: 'Aksesoris & Part',
      satuan: 'Pcs',
      lokasi_rak: 'Etalase-3',
      harga_jual_standar: 80000,
      stok_tersedia: 5,
      stok_minimum: 5,
    },
  ];
  const weeklyRows = [
    { product_id: 'PRD-016', minggu: '2026-11-02', qty_mingguan: 4, frekuensi_mingguan: 10 },
    { product_id: 'PRD-016', minggu: '2026-11-09', qty_mingguan: 6, frekuensi_mingguan: 12 },
    { product_id: 'PRD-016', minggu: '2026-11-16', qty_mingguan: 7, frekuensi_mingguan: 11 },
    { product_id: 'PRD-016', minggu: '2026-11-23', qty_mingguan: 5, frekuensi_mingguan: 14 },
  ];
  const overallRows = [
    {
      product_id: 'PRD-016',
      total_qty: 22,
      min_tanggal: '2026-10-28',
      max_tanggal: '2026-11-27',
    },
  ];

  const [directFeature] = buildSkuMlFeatures(products, weeklyRows, {
    totalDays: 31,
    totalQtyByProduct: new Map([['PRD-016', 22]]),
  });
  assert.equal(directFeature.usulan_stok_minimum, 10);
  assert.equal(directFeature.sales_velocity, 0.73);

  const mockDb = {
    async query(sql) {
      if (sql.includes('FROM products') && !sql.includes('JOIN')) {
        return { rows: products };
      }
      if (sql.includes('FROM transactions tx')) {
        return { rows: overallRows };
      }
      if (sql.includes('FROM transactions t')) {
        return { rows: weeklyRows };
      }
      return { rows: [] };
    },
  };

  let capturedPayload = null;
  const res = createResponse();
  await getRestockPrioritiesHandler(mockDb, async (items) => {
    capturedPayload = items;
    return new Map([
      ['PRD-016', { prioritas_restock: 'Tinggi', probabilitas: { Tinggi: 99, Sedang: 1, Rendah: 0 } }],
    ]);
  })({ query: { sort_by: 'days_of_supply', order: 'asc' } }, res, (err) => {
    throw err;
  });

  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data[0].usulan_stok_minimum, 10);
  assert.equal(capturedPayload[0].sales_velocity, Number((22 / 30).toFixed(4)));
});
