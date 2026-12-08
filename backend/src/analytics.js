import ExcelJS from 'exceljs';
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

export function buildSkuMlFeatures(products, weeklyRows) {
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
    const usulanStokMinimum = Math.max(stokMinimum, Math.ceil(salesVelocity * 14));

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

async function resolveRestockPriorities(database = pool, mlFetcher = fetchMlPredictions, query = {}) {
  const {
    prioritas = null,
    kategori = null,
    sort_by: sortBy = 'days_of_supply',
    order = 'asc',
  } = query;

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
      return {
        items: [],
        meta: {
          is_fallback: false,
          model_source: 'FastAPI ML',
          total: 0,
          summary: { tinggi: 0, sedang: 0, rendah: 0 },
        },
      };
    }

    const { rows: weeklyRows } = await database.query(
      `SELECT
        t.product_id,
        TO_CHAR(DATE_TRUNC('week', t.tanggal)::date, 'YYYY-MM-DD') AS minggu,
        SUM(t.qty_terjual)::float AS qty_mingguan,
        COUNT(DISTINCT t.transaction_id)::int AS frekuensi_mingguan
      FROM transactions t
      JOIN products p ON p.product_id = t.product_id
      WHERE p.is_archived = FALSE
      GROUP BY t.product_id, DATE_TRUNC('week', t.tanggal)::date`,
    );

    const skuFeatures = buildSkuMlFeatures(products, weeklyRows);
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
    : [...enriched];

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

  return { items: filtered, meta };
}

export function getRestockPrioritiesHandler(database = pool, mlFetcher = fetchMlPredictions) {
  return run(async (req, res) => {
    const { items, meta } = await resolveRestockPriorities(database, mlFetcher, req.query);
    return ok(res, 'Rekomendasi prioritas restock berhasil diambil', items, meta);
  });
}

const EXCEL_CELL_BORDER = {
  top: { style: 'thin', color: { argb: 'FFD4E7D6' } },
  left: { style: 'thin', color: { argb: 'FFD4E7D6' } },
  bottom: { style: 'thin', color: { argb: 'FFD4E7D6' } },
  right: { style: 'thin', color: { argb: 'FFD4E7D6' } },
};

const PRIORITY_CELL_STYLE = {
  Tinggi: { fill: 'FFFEE2E2', font: 'FFB91C1C' },
  Sedang: { fill: 'FFFEF3C7', font: 'FFB45309' },
  Rendah: { fill: 'FFDFEED6', font: 'FF173B26' },
};

export function exportRestockReportHandler(database = pool, mlFetcher = fetchMlPredictions) {
  return run(async (req, res) => {
    const { items, meta } = await resolveRestockPriorities(database, mlFetcher, req.query);
    const { kategori = null, prioritas = null } = req.query;

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Silungkang Musik';
    workbook.created = new Date();

    const sheet = workbook.addWorksheet('Prioritas Restock', {
      views: [{ state: 'frozen', ySplit: 6 }],
    });

    sheet.columns = [
      { key: 'no', width: 6 },
      { key: 'product_id', width: 13 },
      { key: 'nama_produk_standar', width: 36 },
      { key: 'kategori', width: 20 },
      { key: 'lokasi_rak', width: 14 },
      { key: 'stok_tersedia', width: 14 },
      { key: 'stok_minimum', width: 12 },
      { key: 'usulan_stok_minimum', width: 13 },
      { key: 'qty_terjual_30d', width: 16 },
      { key: 'sales_velocity', width: 21 },
      { key: 'days_of_supply', width: 21 },
      { key: 'rasio_stok_minimum', width: 16 },
      { key: 'prioritas_restock', width: 18 },
      { key: 'keyakinan', width: 17 },
    ];

    sheet.mergeCells('A1:N1');
    const titleCell = sheet.getCell('A1');
    titleCell.value = 'LAPORAN REKOMENDASI PRIORITAS RESTOCK — SILUNGKANG MUSIK';
    titleCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B26' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(1).height = 30;

    const printedAt = new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'long',
      timeStyle: 'short',
    });
    sheet.mergeCells('A2:N2');
    const metaCell = sheet.getCell('A2');
    metaCell.value = `Dicetak: ${printedAt} WIB   |   Sumber Model: ${meta.model_source}   |   Kategori: ${kategori || 'Semua'}   |   Prioritas: ${prioritas || 'Semua'}`;
    metaCell.font = { name: 'Calibri', size: 10, color: { argb: 'FF51646E' } };
    metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF2F6FA' } };
    metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
    sheet.getRow(2).height = 22;

    sheet.getRow(3).height = 8;

    sheet.mergeCells('A4:B4');
    sheet.getCell('A4').value = 'Total SKU';
    sheet.getCell('C4').value = meta.total;
    sheet.getCell('D4').value = 'Prioritas Tinggi';
    sheet.getCell('E4').value = meta.summary.tinggi;
    sheet.getCell('F4').value = 'Prioritas Sedang';
    sheet.getCell('G4').value = meta.summary.sedang;
    sheet.getCell('H4').value = 'Prioritas Rendah';
    sheet.getCell('I4').value = meta.summary.rendah;

    const summaryRow = sheet.getRow(4);
    summaryRow.height = 22;
    for (let col = 1; col <= 9; col += 1) {
      const cell = summaryRow.getCell(col);
      cell.border = EXCEL_CELL_BORDER;
      cell.font = { name: 'Calibri', size: 10, bold: col % 2 === 1 || col === 3, color: { argb: 'FF182C36' } };
      cell.alignment = { vertical: 'middle', horizontal: col === 1 || col === 4 || col === 6 || col === 8 ? 'left' : 'center', indent: col === 1 || col === 4 || col === 6 || col === 8 ? 1 : 0 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFFFF' } };
    }
    sheet.getCell('E4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIORITY_CELL_STYLE.Tinggi.fill } };
    sheet.getCell('E4').font = { name: 'Calibri', size: 10, bold: true, color: { argb: PRIORITY_CELL_STYLE.Tinggi.font } };
    sheet.getCell('G4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIORITY_CELL_STYLE.Sedang.fill } };
    sheet.getCell('G4').font = { name: 'Calibri', size: 10, bold: true, color: { argb: PRIORITY_CELL_STYLE.Sedang.font } };
    sheet.getCell('I4').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIORITY_CELL_STYLE.Rendah.fill } };
    sheet.getCell('I4').font = { name: 'Calibri', size: 10, bold: true, color: { argb: PRIORITY_CELL_STYLE.Rendah.font } };

    sheet.getRow(5).height = 10;

    const headerLabels = [
      'No',
      'Kode SKU',
      'Nama Produk',
      'Kategori',
      'Lokasi Rak',
      'Stok Saat Ini',
      'Stok Min',
      'Usulan Min',
      'Terjual 30 Hari',
      'Kecepatan Jual (/Hari)',
      'Ketahanan Stok (Hari)',
      'Rasio Stok/Min',
      'Prioritas Restock',
      'Keyakinan ML (%)',
    ];
    const headerRow = sheet.getRow(6);
    headerRow.height = 28;
    headerLabels.forEach((label, index) => {
      const cell = headerRow.getCell(index + 1);
      cell.value = label;
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF173B26' } };
      cell.border = EXCEL_CELL_BORDER;
      cell.alignment = {
        vertical: 'middle',
        horizontal: index === 2 || index === 3 ? 'left' : 'center',
        wrapText: true,
      };
    });
    sheet.autoFilter = 'A6:N6';

    let totalStok = 0;
    let totalTerjual30d = 0;

    items.forEach((item, idx) => {
      const rowNum = 7 + idx;
      const topProb = Number(item.probabilitas?.[item.prioritas_restock] ?? 0);
      totalStok += Number(item.stok_tersedia || 0);
      totalTerjual30d += Number(item.qty_terjual_30d || 0);

      const row = sheet.getRow(rowNum);
      row.height = 22;
      row.values = [
        idx + 1,
        item.product_id,
        item.nama_produk_standar,
        item.kategori,
        item.lokasi_rak || '-',
        item.stok_tersedia,
        item.stok_minimum,
        item.usulan_stok_minimum,
        item.qty_terjual_30d,
        item.sales_velocity,
        item.days_of_supply,
        item.rasio_stok_minimum,
        item.prioritas_restock,
        Number(topProb.toFixed(1)),
      ];

      const zebraColor = idx % 2 === 1 ? 'FFF7FAF6' : 'FFFFFFFF';
      for (let col = 1; col <= 14; col += 1) {
        const cell = row.getCell(col);
        cell.border = EXCEL_CELL_BORDER;
        cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF182C36' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraColor } };
        if (col === 3 || col === 4) {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        } else if (col >= 6 && col <= 12 || col === 14) {
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        }
      }

      [6, 7, 8, 9].forEach((col) => {
        row.getCell(col).numFmt = '#,##0';
      });
      row.getCell(10).numFmt = '0.00';
      row.getCell(11).numFmt = '0.0';
      row.getCell(12).numFmt = '0.00';
      row.getCell(14).numFmt = '0.0';

      const prioStyle = PRIORITY_CELL_STYLE[item.prioritas_restock];
      if (prioStyle) {
        const prioCell = row.getCell(13);
        prioCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: prioStyle.fill } };
        prioCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: prioStyle.font } };
      }
    });

    const totalRowNum = 7 + items.length;
    const totalRow = sheet.getRow(totalRowNum);
    totalRow.height = 24;
    sheet.mergeCells(`A${totalRowNum}:E${totalRowNum}`);
    totalRow.getCell(1).value = 'TOTAL';
    totalRow.getCell(6).value = totalStok;
    totalRow.getCell(9).value = totalTerjual30d;

    for (let col = 1; col <= 14; col += 1) {
      const cell = totalRow.getCell(col);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDFEED6' } };
      cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF173B26' } };
      cell.border = {
        top: { style: 'medium', color: { argb: 'FF173B26' } },
        left: EXCEL_CELL_BORDER.left,
        bottom: { style: 'medium', color: { argb: 'FF173B26' } },
        right: EXCEL_CELL_BORDER.right,
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: col === 1 ? 'left' : 'right',
        indent: col === 1 ? 1 : 0,
      };
    }
    totalRow.getCell(6).numFmt = '#,##0';
    totalRow.getCell(9).numFmt = '#,##0';

    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    const dateSlug = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Jakarta' });
    const filename = `laporan_restock_silungkang_${dateSlug}.xlsx`;

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(buffer);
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
router.get('/restock-priorities/export', validate(restockPriorityQuerySchema, 'query'), exportRestockReportHandler());
router.post('/import-csv', uploadCsv.single('file'), importCsvHandler());

export default router;
