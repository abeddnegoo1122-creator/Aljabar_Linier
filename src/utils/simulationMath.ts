import type {
  ChartPoint,
  MonthlyBreakdownRow,
  SimulationApiResponse,
  SimulationInput,
  SimulationResult,
  SimulationStatus,
} from '../types/stock';

export function formatCurrency(value: number, currency: string = 'IDR'): string {
  if (!Number.isFinite(value)) return '-';
  const code = currency.toUpperCase();

  if (code === 'IDR') {
    return new Intl.NumberFormat('id-ID', {
      style: 'currency',
      currency: 'IDR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(value);
  }

  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: code.length === 3 ? code : 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatNumber(value: number, decimals: number = 2): string {
  if (!Number.isFinite(value)) return '-';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '-';
  return new Intl.NumberFormat('id-ID', {
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) return '0,00%';
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2).replace('.', ',')}%`;
}

export function formatMonthYear(timestamp: number): string {
  return new Intl.DateTimeFormat('id-ID', {
    month: 'short',
    year: 'numeric',
  }).format(new Date(timestamp));
}

export function formatTimeLabel(timestamp: number, range: string): string {
  const date = new Date(timestamp);
  if (range === '1d') {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  if (range === '5d' || range === '1mo') {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Menghitung hasil simulasi saham historis persis sesuai logika Python:
 *   harga_awal = hist["Close"].iloc[0]
 *   harga_akhir = hist["Close"].iloc[-1]
 *   jumlah_unit = deposit_awal / harga_awal
 *   nilai_akhir = jumlah_unit * harga_akhir
 *   selisih_nominal = nilai_akhir - deposit_awal
 *   persentase_total = ((harga_akhir - harga_awal) / harga_awal) * 100
 *   cagr_bulanan = (((harga_akhir / harga_awal) ** (1 / total_bulan)) - 1) * 100
 */
export function computeSimulation(
  input: SimulationInput,
  apiData: SimulationApiResponse,
  livePriceOverride?: number
): SimulationResult {
  const points: ChartPoint[] = apiData.points;
  const totalBulan = input.tahun * 12 + input.bulan;

  const hargaAwal = points[0].close;
  const hargaAkhir = points[points.length - 1].close;

  const jumlahUnit = input.depositAwal / hargaAwal;
  const nilaiAkhir = jumlahUnit * hargaAkhir;
  const selisihNominal = nilaiAkhir - input.depositAwal;
  const persentaseTotal = ((hargaAkhir - hargaAwal) / hargaAwal) * 100;
  const cagrBulanan =
    totalBulan > 0
      ? (Math.pow(hargaAkhir / hargaAwal, 1 / totalBulan) - 1) * 100
      : 0;

  let status: SimulationStatus = 'IMPAS';
  if (selisihNominal > 0.0001) {
    status = 'UNTUNG';
  } else if (selisihNominal < -0.0001) {
    status = 'RUGI';
  }

  const livePrice =
    typeof livePriceOverride === 'number' && livePriceOverride > 0
      ? livePriceOverride
      : apiData.meta.regularMarketPrice || hargaAkhir;

  const livePortfolioValue = jumlahUnit * livePrice;
  const liveDiffNominal = livePortfolioValue - input.depositAwal;
  const liveDiffPct = ((livePrice - hargaAwal) / hargaAwal) * 100;

  const breakdown: MonthlyBreakdownRow[] = points.map((pt, idx) => {
    const prevClose = idx > 0 ? points[idx - 1].close : pt.close;
    const monthlyChangePct =
      idx > 0 && prevClose > 0 ? ((pt.close - prevClose) / prevClose) * 100 : 0;
    const portfolioValue = jumlahUnit * pt.close;
    const profitLossNominal = portfolioValue - input.depositAwal;
    const profitLossPct =
      input.depositAwal > 0 ? (profitLossNominal / input.depositAwal) * 100 : 0;

    return {
      index: idx + 1,
      timestamp: pt.timestamp,
      dateLabel: formatMonthYear(pt.timestamp),
      open: pt.open,
      high: pt.high,
      low: pt.low,
      close: pt.close,
      monthlyChangePct,
      portfolioValue,
      profitLossNominal,
      profitLossPct,
      volume: pt.volume,
    };
  });

  return {
    ticker: apiData.meta.symbol,
    name: apiData.meta.name,
    currency: apiData.meta.currency,
    exchange: apiData.meta.exchange,
    tahun: input.tahun,
    bulan: input.bulan,
    totalBulan,
    depositAwal: input.depositAwal,
    hargaAwal,
    hargaAkhir,
    jumlahUnit,
    nilaiAkhir,
    selisihNominal,
    persentaseTotal,
    cagrBulanan,
    status,
    livePrice,
    livePortfolioValue,
    liveDiffNominal,
    liveDiffPct,
    breakdown,
    calculatedAt: Date.now(),
  };
}

export function exportSimulationCsv(result: SimulationResult): void {
  const headers = [
    'Bulan Ke',
    'Periode',
    'Harga Pembukaan',
    'Tertinggi',
    'Terendah',
    'Harga Penutupan',
    'Perubahan Bulanan (%)',
    'Nilai Portofolio',
    'Selisih vs Deposit',
    'Imbal Hasil (%)',
  ];

  const rows = result.breakdown.map((row) => [
    row.index,
    row.dateLabel,
    row.open.toFixed(2),
    row.high.toFixed(2),
    row.low.toFixed(2),
    row.close.toFixed(2),
    row.monthlyChangePct.toFixed(2),
    row.portfolioValue.toFixed(2),
    row.profitLossNominal.toFixed(2),
    row.profitLossPct.toFixed(2),
  ]);

  const csvContent = [
    `Simulasi Saham,${result.ticker},${result.tahun} Tahun ${result.bulan} Bulan,Deposit Awal,${result.depositAwal}`,
    headers.join(','),
    ...rows.map((r) => r.join(',')),
  ].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `simulasi-${result.ticker}-${result.totalBulan}bln.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
