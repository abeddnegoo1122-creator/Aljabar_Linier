export interface ChartPoint {
  timestamp: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface RealtimeStockMeta {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  regularMarketPrice: number;
  previousClose: number;
  dayHigh: number | null;
  dayLow: number | null;
  volume: number | null;
  marketTime: number;
  marketState: string;
}

export interface RealtimeStockResponse {
  meta: RealtimeStockMeta;
  points: ChartPoint[];
  fetchedAt: number;
}

export interface SimulationApiResponse {
  meta: {
    symbol: string;
    name: string;
    currency: string;
    exchange: string;
    regularMarketPrice: number;
  };
  points: ChartPoint[];
  monthsRequested: number;
  fetchedAt: number;
}

export interface SearchQuote {
  symbol: string;
  name: string;
  exchange: string;
  type: string;
}

export interface SimulationInput {
  ticker: string;
  depositAwal: number;
  tahun: number;
  bulan: number;
}

export interface MonthlyBreakdownRow {
  index: number;
  timestamp: number;
  dateLabel: string;
  open: number;
  high: number;
  low: number;
  close: number;
  monthlyChangePct: number;
  portfolioValue: number;
  profitLossNominal: number;
  profitLossPct: number;
  volume: number;
}

export type SimulationStatus = 'UNTUNG' | 'RUGI' | 'IMPAS';

export interface SimulationResult {
  ticker: string;
  name: string;
  currency: string;
  exchange: string;
  tahun: number;
  bulan: number;
  totalBulan: number;
  depositAwal: number;
  hargaAwal: number;
  hargaAkhir: number;
  jumlahUnit: number;
  nilaiAkhir: number;
  selisihNominal: number;
  persentaseTotal: number;
  cagrBulanan: number;
  status: SimulationStatus;
  livePrice: number;
  livePortfolioValue: number;
  liveDiffNominal: number;
  liveDiffPct: number;
  breakdown: MonthlyBreakdownRow[];
  calculatedAt: number;
}

export interface SavedSimulationEntry {
  id: string;
  ticker: string;
  name: string;
  currency: string;
  depositAwal: number;
  tahun: number;
  bulan: number;
  nilaiAkhir: number;
  persentaseTotal: number;
  cagrBulanan: number;
  status: SimulationStatus;
  savedAt: number;
}

export type RealtimeRangeOption = {
  id: string;
  label: string;
  range: string;
  interval: string;
};
