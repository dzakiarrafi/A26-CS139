import express from 'express';
import multer from 'multer';
import pool from './db.js';
import { fail, ok, run, validate } from './middleware.js';
import {
  analyticsSummaryQuerySchema,
  csvTransactionRowSchema,
  restockPriorityQuerySchema,
} from './schemas.js';

const router = express.Router();

const ML_API_URL = (process.env.ML_API_URL || 'https://api-ml.dzakilabs.my.id').replace(/\/+$/, '');
const REQUIRED_CSV_HEADERS = [
  'transaction_id',
  'tanggal',
  'product_id',
  'qty_terjual',
  'harga_satuan',
  'uang_masuk',
  'uang_keluar',
  'metode_bayar',
  'status_pembayaran',
];
const PRIORITY_ORDER = { Tinggi: 0, Sedang: 1, Rendah: 2 };
const ML_CACHE_TTL_MS = 3 * 60 * 1000;

let restockCache = {
  expiresAt: 0,
  items: null,
};

export function invalidateAnalyticsCache() {
  restockCache = { expiresAt: 0, items: null };
}

function matchesCategory(productCategory, filterCategory) {
  if (!filterCategory) return true;
  if (filterCategory === 'Audio') {
    return productCategory === 'Speaker' || productCategory === 'Kabel & Konektor';
  }
  if (filterCategory === 'Aksesoris') {
    return productCategory === 'Aksesoris & Part';
  }
  return productCategory === filterCategory;
}

const uploadCsv = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const isCsvName = /\.csv$/i.test(file.originalname || '');
    if (!isCsvName) {
      const error = new Error('Hanya file dengan ekstensi .csv yang diperbolehkan');
      error.statusCode = 400;
      return cb(error);
    }
    return cb(null, true);
  },
});

function appendCategoryCondition(kategori, columnExpr, conditions, params) {
  if (!kategori) return;
  if (kategori === 'Audio') {
    conditions.push(`${columnExpr} IN ('Speaker', 'Kabel & Konektor')`);
    return;
  }
  if (kategori === 'Aksesoris') {
    conditions.push(`${columnExpr} = 'Aksesoris & Part'`);
    return;
  }
  params.push(kategori);
  conditions.push(`${columnExpr} = $${params.length}`);
}

function buildWeekRange(minWeekStr, latestWeekStr) {
  const latest = new Date(`${latestWeekStr}T00:00:00Z`);
  const floorCandidate = new Date(latest);
  floorCandidate.setUTCDate(floorCandidate.getUTCDate() - 21);

  const minWeek = new Date(`${minWeekStr}T00:00:00Z`);
  const start = minWeek > floorCandidate ? minWeek : floorCandidate;

  const weeks = [];
  const cursor = new Date(start);
  while (cursor <= latest && weeks.length < 4) {
    weeks.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 7);
  }
  return weeks;
}

function computeSampleStdDev(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  const variance = values.reduce((sum, val) => sum + ((val - mean) ** 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

export function buildSkuMlFeatures(products, weeklyRows, salesRows = []) {
  const salesByProduct = new Map(salesRows.map((row) => [row.product_id, row]));
  const weekTotals = new Map();
  weeklyRows.forEach((row) => {
    weekTotals.set(row.minggu, (weekTotals.get(row.minggu) || 0) + Number(row.frekuensi_mingguan || 0));
  });

  const allWeeks = [...weekTotals.keys()].sort();
  const activeWeeks = allWeeks.filter((w) => weekTotals.get(w) >= 10);
  const effectiveWeeks = activeWeeks.length > 0 ? activeWeeks : allWeeks;

  let weekRange = [];
  if (effectiveWeeks.length > 0) {
    weekRange = buildWeekRange(effectiveWeeks[0], effectiveWeeks[effectiveWeeks.length - 1]);
  }

  const effectiveWeekSet = new Set(effectiveWeeks);
  const weeklyMap = new Map();
  weeklyRows.forEach((row) => {
    if (!effectiveWeekSet.has(row.minggu)) return;
    weeklyMap.set(`${row.product_id}::${row.minggu}`, {
      qty: Number(row.qty_mingguan || 0),
      freq: Number(row.frekuensi_mingguan || 0),
    });
  });

  return products.map((product) => {
    const qtySeries = weekRange.map(
      (minggu) => weeklyMap.get(`${product.product_id}::${minggu}`)?.qty || 0,
    );
    const freqSeries = weekRange.map(
      (minggu) => weeklyMap.get(`${product.product_id}::${minggu}`)?.freq || 0,
    );

    const qty7d = qtySeries.length > 0 ? qtySeries[qtySeries.length - 1] : 0;
    const qty14d = qtySeries.slice(-2).reduce((sum, val) => sum + val, 0);
    const qty30d = qtySeries.reduce((sum, val) => sum + val, 0);
    const freq30d = freqSeries.reduce((sum, val) => sum + val, 0);
    const stdQty30d = computeSampleStdDev(qtySeries);

    const stokTersedia = Number(product.stok_tersedia || 0);
    const stokMinimum = Number(product.stok_minimum || 0);
    const salesVelocity = qty30d / 30;
    const daysOfSupply = stokTersedia / (salesVelocity + 0.01);
    const rasioStokMinimum = stokTersedia / (stokMinimum + 0.01);
    const sales = salesByProduct.get(product.product_id);
    const avgDailySales = Number(sales?.total_qty ?? 0) / Math.max(1, Number(sales?.total_days ?? 1));
    const usulanStokMinimum = Math.max(stokMinimum, Math.ceil(avgDailySales * 14));

    return {
      product_id: product.product_id,
      nama_produk_standar: product.nama_produk_standar,
      kategori: product.kategori,
      satuan: product.satuan || 'Unit',
      lokasi_rak: product.lokasi_rak || null,
      image_url: product.image_url || null,
      harga_jual_standar: Number(product.harga_jual_standar || 0),
      stok_tersedia: stokTersedia,
      stok_minimum: stokMinimum,
      usulan_stok_minimum: usulanStokMinimum,
      qty_terjual_7d: Math.round(qty7d),
      qty_terjual_14d: Math.round(qty14d),
      qty_terjual_30d: Math.round(qty30d),
      std_qty_30d: Number(stdQty30d.toFixed(4)),
      frekuensi_transaksi_30d: Math.round(freq30d),
      sales_velocity: Number(salesVelocity.toFixed(2)),
      days_of_supply: Number(daysOfSupply.toFixed(1)),
      rasio_stok_minimum: Number(rasioStokMinimum.toFixed(2)),
      mlPayload: {
        product_id: product.product_id,
        harga_jual_standar: Math.max(0, Number(product.harga_jual_standar || 0)),
        stok_saat_ini: Math.max(0, stokTersedia),
        stok_minimum: Math.max(0, stokMinimum),
        qty_terjual_7d: Math.max(0, qty7d),
        qty_terjual_14d: Math.max(0, qty14d),
        qty_terjual_30d: Math.max(0, qty30d),
        std_qty_30d: Math.max(0, Number(stdQty30d.toFixed(4))),
        sales_velocity: Math.max(0, Number(salesVelocity.toFixed(4))),
        days_of_supply: Math.max(0, Number(daysOfSupply.toFixed(4))),
        rasio_stok_minimum: Math.max(0, Number(rasioStokMinimum.toFixed(4))),
        frekuensi_transaksi_30d: Math.max(0, freq30d),
        kategori: product.kategori,
      },
    };
  });
}

function classifyRuleFallback(sku) {
  const sisaEst = sku.stok_tersedia - sku.qty_terjual_7d;
  let prioritas = 'Rendah';
  let probabilitas = { Tinggi: 10.0, Sedang: 20.0, Rendah: 70.0 };

  if (sisaEst <= sku.stok_minimum || sku.days_of_supply <= 7) {
    prioritas = 'Tinggi';
    probabilitas = { Tinggi: 85.0, Sedang: 10.0, Rendah: 5.0 };
  } else if (sisaEst <= sku.stok_minimum * 1.5 || sku.days_of_supply <= 14) {
    prioritas = 'Sedang';
    probabilitas = { Tinggi: 20.0, Sedang: 65.0, Rendah: 15.0 };
  }

  return { prioritas_restock: prioritas, probabilitas };
}

export async function fetchMlPredictions(items) {
  const apiUrl = (process.env.ML_API_URL || ML_API_URL).replace(/\/+$/, '');
  const apiKey = (process.env.ML_API_KEY || '').trim();
  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers['X-API-Key'] = apiKey;

  const predictionMap = new Map();
  for (let i = 0; i < items.length; i += 100) {
    const chunk = items.slice(i, i + 100);
    const response = await fetch(`${apiUrl}/predict-batch`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ items: chunk }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new Error(`ML API mengembalikan status ${response.status}: ${detail}`);
    }

    const payload = await response.json();
    const results = Array.isArray(payload?.results) ? payload.results : [];
    results.forEach((result) => {
      if (result.product_id) {
        predictionMap.set(result.product_id, {
          prioritas_restock: result.prediction,
          probabilitas: {
            Tinggi: Number(result.probabilities?.Tinggi ?? 0),
            Sedang: Number(result.probabilities?.Sedang ?? 0),
            Rendah: Number(result.probabilities?.Rendah ?? 0),
          },
        });
      }
    });
  }

  return predictionMap;
}

export function parseCsvBuffer(rawText) {
  const cleanText = rawText.replace(/^\uFEFF/, '');
  const rows = [];
  let currentRow = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleanText.length; i += 1) {
    const ch = cleanText[i];
    const nextCh = cleanText[i + 1];

    if (inQuotes) {
      if (ch === '"' && nextCh === '"') {
        currentField += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && nextCh === '\n') i += 1;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell !== '')) rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField !== '' || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell !== '')) rows.push(currentRow);
  }

  return rows;
}

export function getAnalyticsSummaryHandler(database = pool) {
  return run(async (req, res) => {
    const {
      start_date: startDate = null,
      end_date: endDate = null,
      kategori = null,
    } = req.query;

    const txConditions = [];
    const txParams = [];
    if (startDate) {
      txParams.push(startDate);
      txConditions.push(`t.tanggal >= $${txParams.length}`);
    }
    if (endDate) {
      txParams.push(endDate);
      txConditions.push(`t.tanggal <= $${txParams.length}`);
    }
    appendCategoryCondition(kategori, 'p.kategori', txConditions, txParams);
    const txWhere = txConditions.length > 0 ? `WHERE ${txConditions.join(' AND ')}` : '';

    const prodConditions = ['is_archived = FALSE'];
    const prodParams = [];
    appendCategoryCondition(kategori, 'kategori', prodConditions, prodParams);
    const prodWhere = `WHERE ${prodConditions.join(' AND ')}`;

    const [
      kpiTxResult,
      kpiProdResult,
      categoryResult,
      monthlyResult,
      methodResult,
      statusResult,
    ] = await Promise.all([
      database.query(
        `SELECT
          COALESCE(SUM(t.uang_masuk), 0)::float AS total_omzet,
          COUNT(*)::int AS total_transaksi,
          COALESCE(SUM(t.qty_terjual), 0)::int AS total_unit_terjual
        FROM transactions t
        JOIN products p ON p.product_id = t.product_id
        ${txWhere}`,
        txParams,
      ),
      database.query(
        `SELECT
          COUNT(*)::int AS total_sku_aktif,
          COUNT(*) FILTER (WHERE stok_tersedia <= stok_minimum)::int AS jumlah_sku_stok_kritis
        FROM products
        ${prodWhere}`,
        prodParams,
      ),
      database.query(
        `SELECT
          p.kategori,
          COALESCE(SUM(t.uang_masuk), 0)::float AS total_omzet,
          COALESCE(SUM(t.qty_terjual), 0)::int AS total_unit,
          COUNT(*)::int AS jumlah_transaksi
        FROM transactions t
        JOIN products p ON p.product_id = t.product_id
        ${txWhere}
        GROUP BY p.kategori
        ORDER BY total_omzet DESC`,
        txParams,
      ),
      database.query(
        `SELECT
          TO_CHAR(t.tanggal, 'YYYY-MM') AS bulan,
          COALESCE(SUM(t.uang_masuk), 0)::float AS total_omzet,
          COALESCE(SUM(t.qty_terjual), 0)::int AS total_unit,
          COUNT(*)::int AS jumlah_transaksi
        FROM transactions t
        JOIN products p ON p.product_id = t.product_id
        ${txWhere}
        GROUP BY TO_CHAR(t.tanggal, 'YYYY-MM')
        ORDER BY bulan ASC`,
        txParams,
      ),
      database.query(
        `SELECT
          t.metode_bayar AS metode,
          COUNT(*)::int AS jumlah_transaksi
        FROM transactions t
        JOIN products p ON p.product_id = t.product_id
        ${txWhere}
        GROUP BY t.metode_bayar
        ORDER BY jumlah_transaksi DESC`,
        txParams,
      ),
      database.query(
        `SELECT
          t.status_pembayaran AS status,
          COUNT(*)::int AS jumlah_transaksi
        FROM transactions t
        JOIN products p ON p.product_id = t.product_id
        ${txWhere}
        GROUP BY t.status_pembayaran
        ORDER BY jumlah_transaksi DESC`,
        txParams,
      ),
    ]);

    const txKpi = kpiTxResult.rows[0] || {};
    const prodKpi = kpiProdResult.rows[0] || {};
    const totalTransaksi = Number(txKpi.total_transaksi || 0);

    const calcPct = (count) => (
      totalTransaksi > 0 ? Number(((count / totalTransaksi) * 100).toFixed(1)) : 0
    );

    return ok(res, 'Ringkasan analitik berhasil diambil', {
      filter: {
        start_date: startDate,
        end_date: endDate,
        kategori,
      },
      kpi: {
        total_omzet: Number(txKpi.total_omzet || 0),
        total_transaksi: totalTransaksi,
        total_unit_terjual: Number(txKpi.total_unit_terjual || 0),
        total_sku_aktif: Number(prodKpi.total_sku_aktif || 0),
        jumlah_sku_stok_kritis: Number(prodKpi.jumlah_sku_stok_kritis || 0),
      },
      by_category: categoryResult.rows.map((row) => ({
        kategori: row.kategori,
        total_omzet: Number(row.total_omzet || 0),
        total_unit: Number(row.total_unit || 0),
        jumlah_transaksi: Number(row.jumlah_transaksi || 0),
      })),
      monthly_trend: monthlyResult.rows.map((row) => ({
        bulan: row.bulan,
        total_omzet: Number(row.total_omzet || 0),
        total_unit: Number(row.total_unit || 0),
        jumlah_transaksi: Number(row.jumlah_transaksi || 0),
      })),
      payment_breakdown: {
        metode_bayar: methodResult.rows.map((row) => {
          const count = Number(row.jumlah_transaksi || 0);
          return {
            metode: row.metode,
            jumlah_transaksi: count,
            persentase: calcPct(count),
          };
        }),
        status_pembayaran: statusResult.rows.map((row) => {
          const count = Number(row.jumlah_transaksi || 0);
          return {
            status: row.status,
            jumlah_transaksi: count,
            persentase: calcPct(count),
          };
        }),
      },
    });
  });
}

export function getRestockPrioritiesHandler(database = pool, mlFetcher = fetchMlPredictions) {
  return run(async (req, res) => {
    const {
      prioritas = null,
      kategori = null,
      sort_by: sortBy = 'days_of_supply',
      order = 'asc',
    } = req.query;

    const canUseCache = database === pool && mlFetcher === fetchMlPredictions;
    let baseItems = null;
    let isFallback = false;
    let modelSource = 'FastAPI ML';
    let fallbackReason = null;

    if (canUseCache && restockCache.items && Date.now() < restockCache.expiresAt) {
      baseItems = restockCache.items;
    } else {
      const prodConditions = ['is_archived = FALSE'];
      const prodParams = [];
      if (!canUseCache) {
        appendCategoryCondition(kategori, 'kategori', prodConditions, prodParams);
      }

      const { rows: products } = await database.query(
        `SELECT
          product_id, nama_produk_standar, kategori, satuan, lokasi_rak,
          image_url, harga_jual_standar, stok_tersedia, stok_minimum
        FROM products
        WHERE ${prodConditions.join(' AND ')}
        ORDER BY product_id ASC`,
        prodParams,
      );

      if (products.length === 0) {
        return ok(res, 'Rekomendasi prioritas restock berhasil diambil', [], {
          is_fallback: false,
          model_source: 'FastAPI ML',
          total: 0,
          summary: { tinggi: 0, sedang: 0, rendah: 0 },
        });
      }

      const [{ rows: weeklyRows }, { rows: overallRows }] = await Promise.all([
        database.query(
          `SELECT
            t.product_id,
            TO_CHAR(DATE_TRUNC('week', t.tanggal)::date, 'YYYY-MM-DD') AS minggu,
            SUM(t.qty_terjual)::float AS qty_mingguan,
            COUNT(DISTINCT t.transaction_id)::int AS frekuensi_mingguan
          FROM transactions t
          JOIN products p ON p.product_id = t.product_id
          WHERE p.is_archived = FALSE
          GROUP BY t.product_id, DATE_TRUNC('week', t.tanggal)::date`,
        ),
        database.query(
          `SELECT
            tx.product_id,
            SUM(tx.qty_terjual)::float AS total_qty,
            TO_CHAR(MIN(tx.tanggal)::date, 'YYYY-MM-DD') AS min_tanggal,
            TO_CHAR(MAX(tx.tanggal)::date, 'YYYY-MM-DD') AS max_tanggal
          FROM transactions tx
          JOIN products p ON p.product_id = tx.product_id
          WHERE p.is_archived = FALSE
          GROUP BY tx.product_id`,
        ),
      ]);

      let overallStats = null;
      if (Array.isArray(overallRows) && overallRows.length > 0) {
        const totalQtyByProduct = new Map();
        let minDate = null;
        let maxDate = null;
        overallRows.forEach((row) => {
          totalQtyByProduct.set(row.product_id, Number(row.total_qty || 0));
          if (row.min_tanggal && (!minDate || row.min_tanggal < minDate)) minDate = row.min_tanggal;
          if (row.max_tanggal && (!maxDate || row.max_tanggal > maxDate)) maxDate = row.max_tanggal;
        });
        if (minDate && maxDate) {
          const totalDays = Math.max(
            1,
            Math.round((new Date(`${maxDate}T00:00:00Z`) - new Date(`${minDate}T00:00:00Z`)) / 86400000) + 1,
          );
          overallStats = { totalDays, totalQtyByProduct };
        }
      }

      // Match Streamlit's default period: first through last transaction date, inclusive.
      const { rows: salesRows } = await database.query(
        `WITH period AS (
          SELECT GREATEST(1, MAX(tanggal)::date - MIN(tanggal)::date + 1) AS total_days
          FROM transactions
        )
        SELECT product_id, SUM(qty_terjual) AS total_qty, period.total_days
        FROM transactions
        CROSS JOIN period
        GROUP BY product_id, period.total_days`,
      );

      const skuFeatures = buildSkuMlFeatures(products, weeklyRows, salesRows);
      let predictionMap = new Map();

      try {
        predictionMap = await mlFetcher(skuFeatures.map((sku) => sku.mlPayload));
        if (predictionMap.size === 0) {
          isFallback = true;
          modelSource = 'Rule-based fallback';
          fallbackReason = 'ML API mengembalikan hasil kosong';
        } else if (predictionMap.size < skuFeatures.length) {
          const missingCount = skuFeatures.length - predictionMap.size;
          isFallback = true;
          modelSource = 'FastAPI ML (Fallback Parsial)';
          fallbackReason = `${missingCount} SKU tidak memiliki hasil ML dan memakai fallback lokal`;
        }
      } catch (error) {
        isFallback = true;
        modelSource = 'Rule-based fallback';
        fallbackReason = error.message;
      }

      baseItems = skuFeatures.map((sku) => {
        const mlResult = predictionMap.get(sku.product_id);
        const pred = mlResult || classifyRuleFallback(sku);
        const { mlPayload, ...publicFields } = sku;
        void mlPayload;
        return {
          ...publicFields,
          ...pred,
        };
      });

      if (canUseCache && !isFallback) {
        restockCache = {
          expiresAt: Date.now() + ML_CACHE_TTL_MS,
          items: baseItems,
        };
      }
    }

    const enriched = canUseCache
      ? baseItems.filter((item) => matchesCategory(item.kategori, kategori))
      : baseItems;

    const summary = {
      tinggi: enriched.filter((item) => item.prioritas_restock === 'Tinggi').length,
      sedang: enriched.filter((item) => item.prioritas_restock === 'Sedang').length,
      rendah: enriched.filter((item) => item.prioritas_restock === 'Rendah').length,
    };

    const filtered = prioritas
      ? enriched.filter((item) => item.prioritas_restock === prioritas)
      : enriched;

    const dir = order === 'desc' ? -1 : 1;
    filtered.sort((a, b) => {
      const diff = (a[sortBy] - b[sortBy]) * dir;
      if (diff !== 0) return diff;
      const prioDiff = (PRIORITY_ORDER[a.prioritas_restock] ?? 9)
        - (PRIORITY_ORDER[b.prioritas_restock] ?? 9);
      if (prioDiff !== 0) return prioDiff;
      return a.product_id.localeCompare(b.product_id);
    });

    const meta = {
      is_fallback: isFallback,
      model_source: modelSource,
      total: filtered.length,
      summary,
    };
    if (fallbackReason) meta.fallback_reason = fallbackReason;

    return ok(res, 'Rekomendasi prioritas restock berhasil diambil', filtered, meta);
  });
}

export function importCsvHandler(database = pool) {
  return run(async (req, res) => {
    if (!req.file) {
      return fail(res, 400, 'File CSV wajib diunggah pada field "file"');
    }

    const parsedRows = parseCsvBuffer(req.file.buffer.toString('utf-8'));
    if (parsedRows.length === 0) {
      return fail(res, 400, 'File CSV kosong');
    }

    const headers = parsedRows[0].map((col) => col.trim());
    const missingHeaders = REQUIRED_CSV_HEADERS.filter((col) => !headers.includes(col));
    if (missingHeaders.length > 0) {
      return fail(res, 400, 'Format kolom CSV tidak sesuai dengan skema transaksi', [
        {
          field: 'file',
          message: `Kolom wajib tidak ditemukan: ${missingHeaders.join(', ')}. Kolom yang dibutuhkan: ${REQUIRED_CSV_HEADERS.join(', ')}`,
        },
      ]);
    }

    const dataRows = parsedRows.slice(1);
    if (dataRows.length === 0) {
      return fail(res, 400, 'File CSV tidak memiliki baris data transaksi');
    }

    const { rows: productRows } = await database.query('SELECT product_id FROM products');
    const knownProducts = new Set(productRows.map((p) => p.product_id));

    const headerIndex = new Map(headers.map((h, idx) => [h, idx]));
    const validatedRows = [];
    const rowErrors = [];

    dataRows.forEach((cells, idx) => {
      const rowNum = idx + 2;
      const rawObj = {};
      headers.forEach((h) => {
        const val = cells[headerIndex.get(h)];
        if (val !== undefined && val !== '') rawObj[h] = val;
      });

      const { error, value } = csvTransactionRowSchema.validate(rawObj, {
        abortEarly: false,
        stripUnknown: true,
        convert: true,
      });

      if (error) {
        if (rowErrors.length < 10) {
          rowErrors.push({
            field: `row_${rowNum}`,
            message: `Baris ${rowNum}: ${error.details.map((d) => d.message).join('; ')}`,
          });
        }
        return;
      }

      if (!knownProducts.has(value.product_id)) {
        if (rowErrors.length < 10) {
          rowErrors.push({
            field: `row_${rowNum}`,
            message: `Baris ${rowNum}: product_id "${value.product_id}" tidak terdaftar di master produk`,
          });
        }
        return;
      }

      validatedRows.push(value);
    });

    if (rowErrors.length > 0) {
      return fail(res, 400, 'Sebagian baris CSV tidak valid', rowErrors);
    }

    const client = await database.connect();
    let insertedRows = 0;

    try {
      await client.query('BEGIN');
      const chunkSize = 500;
      for (let start = 0; start < validatedRows.length; start += chunkSize) {
        const chunk = validatedRows.slice(start, start + chunkSize);
        const placeholders = [];
        const values = [];

        chunk.forEach((row, index) => {
          const base = index * 10;
          placeholders.push(
            `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10})`,
          );
          values.push(
            row.transaction_id,
            row.tanggal,
            row.product_id,
            row.qty_terjual,
            row.harga_satuan,
            row.uang_masuk,
            row.uang_keluar,
            row.metode_bayar,
            row.status_pembayaran,
            row.sumber_data || 'Upload_CSV',
          );
        });

        const insertRes = await client.query(
          `INSERT INTO transactions (
            transaction_id, tanggal, product_id, qty_terjual, harga_satuan,
            uang_masuk, uang_keluar, metode_bayar, status_pembayaran, sumber_data
          ) VALUES ${placeholders.join(', ')}
          ON CONFLICT (transaction_id) DO NOTHING`,
          values,
        );
        insertedRows += insertRes.rowCount || 0;
      }

      await client.query('COMMIT');
      if (insertedRows > 0) invalidateAnalyticsCache();
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    return ok(res, 'Data CSV berhasil divalidasi dan diimpor', {
      total_rows: validatedRows.length,
      inserted_rows: insertedRows,
      skipped_duplicates: validatedRows.length - insertedRows,
    });
  });
}

router.get('/summary', validate(analyticsSummaryQuerySchema, 'query'), getAnalyticsSummaryHandler());
router.get('/restock-priorities', validate(restockPriorityQuerySchema, 'query'), getRestockPrioritiesHandler());
router.post('/import-csv', uploadCsv.single('file'), importCsvHandler());

export default router;
