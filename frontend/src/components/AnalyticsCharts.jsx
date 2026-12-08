import { useState } from 'react';
import { formatCompactRupiah, formatMonthLabel } from '../services/analyticsApi';
import { formatRupiah } from '../services/productsApi';

const METHOD_COLORS = {
  Tunai: '#173B26',
  'Transfer Mandiri': '#A2F950',
  'Tidak Tercatat': '#B8CEBE',
};

const STATUS_STYLE = {
  Lunas: {
    bar: 'bg-forest',
    dot: 'bg-forest',
  },
  DP: {
    bar: 'bg-amber-600',
    dot: 'bg-amber-600',
  },
  'Belum Bayar': {
    bar: 'bg-red-600',
    dot: 'bg-red-600',
  },
};

function buildSmoothPath(points, minY, maxY) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  if (points.length === 2) {
    const midX = ((points[0].x + points[1].x) / 2).toFixed(1);
    return `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)} C ${midX} ${points[0].y.toFixed(1)}, ${midX} ${points[1].y.toFixed(1)}, ${points[1].x.toFixed(1)} ${points[1].y.toFixed(1)}`;
  }

  const n = points.length;
  const slopes = [];
  for (let i = 0; i < n - 1; i += 1) {
    const dx = points[i + 1].x - points[i].x;
    slopes.push(dx === 0 ? 0 : (points[i + 1].y - points[i].y) / dx);
  }

  const tangents = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i += 1) {
    if (slopes[i - 1] * slopes[i] <= 0) {
      tangents[i] = 0;
    } else {
      tangents[i] = (slopes[i - 1] + slopes[i]) / 2;
    }
  }

  for (let i = 0; i < n - 1; i += 1) {
    if (slopes[i] === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / slopes[i];
      const beta = tangents[i + 1] / slopes[i];
      const sqSum = (alpha * alpha) + (beta * beta);
      if (sqSum > 9) {
        const scale = 3 / Math.sqrt(sqSum);
        tangents[i] = scale * alpha * slopes[i];
        tangents[i + 1] = scale * beta * slopes[i];
      }
    }
  }

  const clampY = (y) => Math.max(minY, Math.min(maxY, y));
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < n - 1; i += 1) {
    const dx = (points[i + 1].x - points[i].x) / 3;
    const cp1x = points[i].x + dx;
    const cp1y = clampY(points[i].y + (tangents[i] * dx));
    const cp2x = points[i + 1].x - dx;
    const cp2y = clampY(points[i + 1].y - (tangents[i + 1] * dx));
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${points[i + 1].x.toFixed(1)} ${points[i + 1].y.toFixed(1)}`;
  }
  return path;
}

export function MonthlyTrendChart({ data = [] }) {
  const [metric, setMetric] = useState('total_omzet');
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const isOmzet = metric === 'total_omzet';
  const accentColor = isOmzet ? '#173B26' : '#376E4D';
  const gradientId = isOmzet ? 'trendAreaOmzet' : 'trendAreaTrx';

  const width = 680;
  const height = 248;
  const pad = { top: 28, right: 18, bottom: 32, left: 66 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const values = data.map((d) => Number(d[metric] || 0));
  const rawMax = Math.max(1, ...values);
  const maxVal = rawMax * 1.1;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => maxVal * ratio);

  const points = data.map((item, idx) => {
    const x = data.length === 1
      ? pad.left + (plotW / 2)
      : pad.left + ((idx / (data.length - 1)) * plotW);
    const y = pad.top + plotH - ((Number(item[metric] || 0) / maxVal) * plotH);
    return { x, y, item, idx };
  });

  const smoothLine = buildSmoothPath(points, pad.top, pad.top + plotH);
  const smoothArea = points.length > 1
    ? `${smoothLine} L ${points.at(-1).x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
    : '';

  const labelStep = Math.max(1, Math.ceil(data.length / 7));
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;
  const displayPoint = activePoint || points.at(-1);

  let tooltipX = 0;
  let tooltipY = 0;
  if (activePoint) {
    const boxW = 166;
    tooltipX = Math.max(pad.left, Math.min(width - pad.right - boxW, activePoint.x - (boxW / 2)));
    tooltipY = Math.max(4, activePoint.y - 62);
  }

  return (
    <section className="rounded-[20px] bg-soft-green p-5 sm:p-6 flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-forest">Tren Penjualan Bulanan</h2>
          <p className="text-xs text-muted mt-0.5">
            Pergerakan omzet dan frekuensi transaksi tiap bulan
          </p>
        </div>

        <div className="inline-flex rounded-[10px] bg-white p-1 border border-line">
          <button
            type="button"
            onClick={() => setMetric('total_omzet')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isOmzet ? 'bg-forest text-white' : 'text-muted hover:text-forest'
            }`}
          >
            Omzet
          </button>
          <button
            type="button"
            onClick={() => setMetric('jumlah_transaksi')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              !isOmzet ? 'bg-forest text-white' : 'text-muted hover:text-forest'
            }`}
          >
            Transaksi
          </button>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-[248px] flex items-center justify-center rounded-2xl bg-white border border-line text-sm text-muted">
          Belum ada data transaksi pada periode ini
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-line p-4">
          {displayPoint && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2 border-b border-line/70 text-xs">
              <div className="flex items-center gap-2">
                <span className="size-2 rounded-full" style={{ backgroundColor: accentColor }} />
                <span className="font-semibold text-forest">
                  {formatMonthLabel(displayPoint.item.bulan)} ({displayPoint.item.bulan})
                </span>
                {!activePoint && <span className="text-[11px] text-muted">· Bulan terbaru</span>}
              </div>
              <div className="flex flex-wrap items-center gap-3 tabular-nums text-muted">
                <span>
                  Omzet: <strong className="text-forest">{formatRupiah(displayPoint.item.total_omzet)}</strong>
                </span>
                <span>
                  Transaksi: <strong className="text-forest">{displayPoint.item.jumlah_transaksi}</strong>
                </span>
                <span>
                  Unit: <strong className="text-forest">{displayPoint.item.total_unit}</strong>
                </span>
              </div>
            </div>
          )}

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-auto overflow-visible select-none"
            role="img"
            aria-label="Grafik tren penjualan bulanan"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accentColor} stopOpacity="0.16" />
                <stop offset="100%" stopColor={accentColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {yTicks.map((val, i) => {
              const y = pad.top + plotH - ((val / maxVal) * plotH);
              return (
                <g key={i}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="#DCE5EA"
                    strokeDasharray={i === 0 ? undefined : '4 4'}
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#51646E"
                  >
                    {isOmzet ? formatCompactRupiah(val) : Math.round(val)}
                  </text>
                </g>
              );
            })}

            {smoothArea && <path d={smoothArea} fill={`url(#${gradientId})`} />}
            {smoothLine && (
              <path
                d={smoothLine}
                fill="none"
                stroke={accentColor}
                strokeWidth="2.8"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}

            {points.map((pt) => {
              const showXLabel = pt.idx % labelStep === 0 || pt.idx === points.length - 1;
              const isHovered = activePoint?.idx === pt.idx;
              return (
                <g key={pt.item.bulan}>
                  {showXLabel && (
                    <text
                      x={pt.x}
                      y={height - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fill={isHovered ? '#182c36' : '#51646E'}
                      fontWeight={isHovered ? '600' : '400'}
                    >
                      {formatMonthLabel(pt.item.bulan)}
                    </text>
                  )}

                  {isHovered && (
                    <line
                      x1={pt.x}
                      y1={pad.top}
                      x2={pt.x}
                      y2={pad.top + plotH}
                      stroke={accentColor}
                      strokeOpacity="0.3"
                      strokeDasharray="3 3"
                    />
                  )}
                </g>
              );
            })}

            {points.length === 1 && !activePoint && (
              <g pointerEvents="none">
                <circle
                  cx={points[0].x}
                  cy={points[0].y}
                  r="9"
                  fill={accentColor}
                  fillOpacity="0.14"
                />
                <circle
                  cx={points[0].x}
                  cy={points[0].y}
                  r="5"
                  fill="#ffffff"
                  stroke={accentColor}
                  strokeWidth="2.8"
                />
              </g>
            )}

            {activePoint && (
              <g pointerEvents="none">
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="8"
                  fill={accentColor}
                  fillOpacity="0.14"
                />
                <circle
                  cx={activePoint.x}
                  cy={activePoint.y}
                  r="4.5"
                  fill="#ffffff"
                  stroke={accentColor}
                  strokeWidth="2.5"
                />
                <g transform={`translate(${tooltipX}, ${tooltipY})`}>
                  <rect
                    width="166"
                    height="46"
                    rx="10"
                    fill="#182c36"
                    fillOpacity="0.96"
                  />
                  <text x="12" y="18" fontSize="10" fill="#DCE5EA" fontWeight="500">
                    {formatMonthLabel(activePoint.item.bulan)} · {activePoint.item.jumlah_transaksi} trx
                  </text>
                  <text x="12" y="34" fontSize="11.5" fill="#ffffff" fontWeight="600">
                    {isOmzet
                      ? formatRupiah(activePoint.item.total_omzet)
                      : `${activePoint.item.jumlah_transaksi} Transaksi`}
                  </text>
                </g>
              </g>
            )}

            {points.map((pt, i) => {
              if (points.length === 1) {
                return (
                  <rect
                    key={`hover-${pt.item.bulan}`}
                    x={pad.left}
                    y={pad.top}
                    width={plotW}
                    height={plotH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(pt.idx)}
                  />
                );
              }
              const bandWidth = plotW / Math.max(1, points.length - 1);
              const rectX = i === 0 ? pad.left : pt.x - (bandWidth / 2);
              const rectW = i === 0 || i === points.length - 1 ? bandWidth / 2 : bandWidth;
              return (
                <rect
                  key={`hover-${pt.item.bulan}`}
                  x={rectX}
                  y={pad.top}
                  width={Math.max(8, rectW)}
                  height={plotH}
                  fill="transparent"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredIdx(pt.idx)}
                />
              );
            })}
          </svg>
        </div>
      )}
    </section>
  );
}

export function CategoryPerformanceChart({ data = [] }) {
  const [metric, setMetric] = useState('total_omzet');
  const [hoveredCat, setHoveredCat] = useState(null);

  const isOmzet = metric === 'total_omzet';
  const sorted = [...data].sort((a, b) => Number(b[metric] || 0) - Number(a[metric] || 0));
  const maxVal = Math.max(1, ...sorted.map((d) => Number(d[metric] || 0)));
  const totalAll = sorted.reduce((sum, d) => sum + Number(d[metric] || 0), 0);

  return (
    <section className="rounded-[20px] bg-soft-green p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-forest">Performa Penjualan per Kategori</h2>
          <p className="text-xs text-muted mt-0.5">
            Kontribusi kategori berdasarkan omzet dan volume unit terjual
          </p>
        </div>

        <div className="inline-flex rounded-[10px] bg-white p-1 border border-line">
          <button
            type="button"
            onClick={() => setMetric('total_omzet')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              isOmzet ? 'bg-forest text-white' : 'text-muted hover:text-forest'
            }`}
          >
            Omzet
          </button>
          <button
            type="button"
            onClick={() => setMetric('total_unit')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              !isOmzet ? 'bg-forest text-white' : 'text-muted hover:text-forest'
            }`}
          >
            Unit Terjual
          </button>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="py-12 text-center rounded-2xl bg-white border border-line text-sm text-muted">
          Belum ada data penjualan per kategori
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-line p-4 sm:p-5 space-y-3">
          {sorted.map((row, idx) => {
            const val = Number(row[metric] || 0);
            const pctWidth = Math.max(3, Math.round((val / maxVal) * 100));
            const share = totalAll > 0 ? ((val / totalAll) * 100).toFixed(1) : '0.0';
            const isLeader = idx === 0;
            const isHovered = hoveredCat === row.kategori;

            let barColor = '#9AB0A3';
            if (isLeader) barColor = '#173B26';
            else if (isHovered) barColor = '#215236';

            return (
              <div
                key={row.kategori}
                onMouseEnter={() => setHoveredCat(row.kategori)}
                onMouseLeave={() => setHoveredCat(null)}
                className={`rounded-xl px-3 py-2 -mx-3 transition-colors ${
                  isHovered ? 'bg-soft-green' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className="w-4 text-muted font-medium tabular-nums">
                      {idx + 1}.
                    </span>
                    <span className="text-sm font-semibold text-forest">{row.kategori}</span>
                    <span className="text-xs text-muted tabular-nums">
                      {share}%
                    </span>
                  </div>

                  <div className="flex items-center gap-3 tabular-nums">
                    <span className="text-muted">
                      {isOmzet
                        ? `${row.total_unit.toLocaleString('id-ID')} unit · ${row.jumlah_transaksi.toLocaleString('id-ID')} trx`
                        : `${formatRupiah(row.total_omzet)} · ${row.jumlah_transaksi.toLocaleString('id-ID')} trx`}
                    </span>
                    <strong className="text-sm font-semibold text-forest">
                      {isOmzet
                        ? formatRupiah(row.total_omzet)
                        : `${row.total_unit.toLocaleString('id-ID')} unit`}
                    </strong>
                  </div>
                </div>

                <div className="h-2.5 w-full rounded-full bg-[#E2EBF0] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-colors duration-200"
                    style={{ width: `${pctWidth}%`, backgroundColor: barColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export function PaymentBreakdownCard({ breakdown }) {
  const [hoveredMethod, setHoveredMethod] = useState(null);

  const metodeList = breakdown?.metode_bayar || [];
  const statusList = breakdown?.status_pembayaran || [];
  const totalTx = metodeList.reduce((sum, m) => sum + Number(m.jumlah_transaksi || 0), 0);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const nonZeroCount = metodeList.filter((m) => Number(m.jumlah_transaksi || 0) > 0).length;
  const gapSize = nonZeroCount > 1 ? 6 : 0;
  let offsetAccumulator = 0;

  const segments = metodeList.map((item) => {
    const count = Number(item.jumlah_transaksi || 0);
    const ratio = totalTx > 0 ? count / totalTx : 0;
    const rawLen = ratio * circumference;
    const drawLen = rawLen > 0 ? Math.max(2, rawLen - gapSize) : 0;
    const segment = {
      ...item,
      color: METHOD_COLORS[item.metode] || '#B8CEBE',
      dashArray: `${drawLen} ${Math.max(0, circumference - drawLen)}`,
      dashOffset: -(offsetAccumulator + (gapSize / 2)),
    };
    offsetAccumulator += rawLen;
    return segment;
  });

  const activeMethod = hoveredMethod
    ? metodeList.find((m) => m.metode === hoveredMethod)
    : null;

  return (
    <section className="rounded-[20px] bg-soft-green p-5 sm:p-6 flex flex-col justify-between">
      <div className="mb-4">
        <h2 className="text-base font-semibold text-forest">Metode & Status Pembayaran</h2>
        <p className="text-xs text-muted mt-0.5">
          Saluran pembayaran dan status pelunasan transaksi
        </p>
      </div>

      <div className="space-y-4">
        <div className="rounded-2xl bg-white border border-line p-4 flex flex-col sm:flex-row items-center gap-3">
          <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="56"
                cy="56"
                r={radius}
                fill="none"
                stroke="#F2F6FA"
                strokeWidth="12"
              />
              {segments.map((seg) => {
                const isSelected = hoveredMethod === seg.metode;
                return (
                  <circle
                    key={seg.metode}
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? '14' : '12'}
                    strokeLinecap="round"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    opacity={hoveredMethod && !isSelected ? 0.35 : 1}
                    className="transition-[opacity,stroke-width] duration-200 cursor-pointer"
                    onMouseEnter={() => setHoveredMethod(seg.metode)}
                    onMouseLeave={() => setHoveredMethod(null)}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
              <span className="text-base font-semibold text-forest tabular-nums">
                {activeMethod
                  ? `${activeMethod.persentase}%`
                  : totalTx.toLocaleString('id-ID')}
              </span>
              <span className="text-[11px] text-muted truncate max-w-[74px]">
                {activeMethod ? activeMethod.metode : 'Transaksi'}
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-0 w-full space-y-1.5">
            {metodeList.length === 0 ? (
              <p className="text-xs text-muted">Belum ada data metode bayar</p>
            ) : (
              metodeList.map((item) => {
                const isSelected = hoveredMethod === item.metode;
                return (
                  <div
                    key={item.metode}
                    onMouseEnter={() => setHoveredMethod(item.metode)}
                    onMouseLeave={() => setHoveredMethod(null)}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                      isSelected ? 'bg-soft-green' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="size-2.5 rounded-full shrink-0 ring-1 ring-[#173B26]/20"
                        style={{ backgroundColor: METHOD_COLORS[item.metode] || '#B8CEBE' }}
                      />
                      <span className="text-forest font-medium truncate">{item.metode}</span>
                    </div>
                    <span className="text-muted tabular-nums whitespace-nowrap shrink-0">
                      <strong className="text-forest">{item.persentase}%</strong> ({item.jumlah_transaksi.toLocaleString('id-ID')})
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-line p-4 space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-forest">Status Pelunasan</p>
            <span className="text-[11px] text-muted tabular-nums">
              Total {totalTx.toLocaleString('id-ID')} trx
            </span>
          </div>

          {statusList.length === 0 ? (
            <p className="text-xs text-muted">Belum ada data status pembayaran</p>
          ) : (
            <>
              <div className="h-3 w-full rounded-full bg-[#E2EBF0] overflow-hidden flex gap-0.5 p-0.5">
                {statusList.map((item) => {
                  const style = STATUS_STYLE[item.status] || { bar: 'bg-slate-400' };
                  return (
                    <div
                      key={item.status}
                      className={`h-full rounded-full ${style.bar} transition-opacity duration-200`}
                      style={{ width: `${Math.max(2, item.persentase)}%` }}
                      title={`${item.status}: ${item.persentase}% (${item.jumlah_transaksi} trx)`}
                    />
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {statusList.map((item) => {
                  const style = STATUS_STYLE[item.status] || { dot: 'bg-slate-400' };
                  return (
                    <div
                      key={item.status}
                      className="flex items-center justify-between px-3 py-2 rounded-xl border border-line bg-white text-xs text-forest"
                    >
                      <span className="inline-flex items-center gap-2 font-medium">
                        <span className={`size-2 rounded-full ${style.dot}`} />
                        {item.status}
                      </span>
                      <span className="tabular-nums text-muted">
                        <strong className="text-forest">{item.persentase}%</strong> ({item.jumlah_transaksi.toLocaleString('id-ID')})
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

export function DaysOfSupplyChart({ items = [] }) {
  const topUrgent = [...items]
    .sort((a, b) => Number(a.days_of_supply) - Number(b.days_of_supply))
    .slice(0, 10);

  const maxDos = Math.max(21, ...topUrgent.map((item) => Number(item.days_of_supply || 0)));
  const critPct = ((7 / maxDos) * 100).toFixed(2);
  const warnPct = ((14 / maxDos) * 100).toFixed(2);

  return (
    <section className="rounded-[20px] bg-soft-green p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-forest">Ketahanan Stok Terpendek (Top 10 SKU)</h2>
          <p className="text-xs text-muted mt-0.5">
            Estimasi sisa hari sebelum stok habis beserta batas kritis 7 hari dan pantau 14 hari
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-red-600" />
            Kritis (&le; 7 hari)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-amber-600" />
            Pantau (&le; 14 hari)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-forest" />
            Aman (&gt; 14 hari)
          </span>
        </div>
      </div>

      {topUrgent.length === 0 ? (
        <div className="py-10 text-center rounded-2xl bg-white border border-line text-sm text-muted">
          Tidak ada produk pada filter kategori/prioritas saat ini
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-line p-4 sm:p-5 space-y-3">
          {topUrgent.map((item) => {
            const dos = Number(item.days_of_supply || 0);
            const widthPct = Math.min(100, Math.max(3, Math.round((dos / maxDos) * 100)));
            let barColor = 'bg-forest';
            if (dos <= 7) barColor = 'bg-red-600';
            else if (dos <= 14) barColor = 'bg-amber-600';

            return (
              <div key={item.product_id} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 text-xs">
                <div className="sm:col-span-5 flex items-center justify-between gap-2 min-w-0">
                  <span className="font-medium text-forest truncate" title={item.nama_produk_standar}>
                    {item.nama_produk_standar}
                  </span>
                  <span className="text-[11px] text-muted shrink-0 tabular-nums">
                    {item.stok_tersedia} {item.satuan}
                  </span>
                </div>

                <div className="sm:col-span-5 relative">
                  <div className="h-2.5 w-full rounded-full bg-[#E2EBF0] overflow-hidden relative">
                    <div
                      className={`h-full rounded-full ${barColor} transition-opacity duration-200 relative z-10`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <div
                    className="absolute top-0 bottom-0 border-l border-dashed border-muted/45 pointer-events-none z-20"
                    style={{ left: `${critPct}%` }}
                    title="Batas kritis 7 hari"
                  />
                  <div
                    className="absolute top-0 bottom-0 border-l border-dashed border-muted/45 pointer-events-none z-20"
                    style={{ left: `${warnPct}%` }}
                    title="Batas pantau 14 hari"
                  />
                </div>

                <div className="sm:col-span-2 flex items-center justify-end gap-2 tabular-nums">
                  <strong className="text-forest">{dos} hari</strong>
                  <span className="text-[11px] text-muted">({item.prioritas_restock})</span>
                </div>
              </div>
            );
          })}

          <div className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 pt-1 text-[11px] text-muted tabular-nums">
            <div className="sm:col-span-5" />
            <div className="sm:col-span-5 relative h-3">
              <span
                className="absolute -translate-x-1/2"
                style={{ left: `${critPct}%` }}
              >
                7h
              </span>
              <span
                className="absolute -translate-x-1/2"
                style={{ left: `${warnPct}%` }}
              >
                14h
              </span>
            </div>
            <div className="sm:col-span-2" />
          </div>
        </div>
      )}
    </section>
  );
}
