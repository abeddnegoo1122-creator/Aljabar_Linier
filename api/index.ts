import express from 'express';
import type { Request, Response } from 'express';

const YAHOO_CHART_HOST = 'https://query1.finance.yahoo.com';
const TICKER_REGEX = /^[A-Z0-9.\-^=]{1,20}$/;
const ALLOWED_RANGES = new Set(['1d', '5d', '1mo', '3mo', '6mo', '1y', '2y', '5y', '10y', 'max']);
const ALLOWED_INTERVALS = new Set(['1m', '2m', '5m', '15m', '30m', '60m', '1h', '1d', '1wk', '1mo']);

interface YahooChartPoint {
  timestamp: number;
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface YahooChartResponse {
  chart?: {
    result?: Array<{
      meta?: {
        symbol?: string;
        longName?: string;
        shortName?: string;
        currency?: string;
        exchangeName?: string;
        fullExchangeName?: string;
        regularMarketPrice?: number;
        chartPreviousClose?: number;
        previousClose?: number;
        regularMarketDayHigh?: number;
        regularMarketDayLow?: number;
        regularMarketVolume?: number;
        regularMarketTime?: number;
        marketState?: string;
      };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: {
      code?: string;
      description?: string;
    } | null;
  };
}

function sanitizeTicker(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!TICKER_REGEX.test(cleaned)) {
    return null;
  }
  return cleaned;
}

async function fetchYahooJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'application/json',
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`Yahoo Finance merespons status ${response.status}`);
  }

  return (await response.json()) as T;
}

function parseChartPoints(
  result: NonNullable<NonNullable<YahooChartResponse['chart']>['result']>[number]
): YahooChartPoint[] {
  const timestamps = result.timestamp ?? [];
  const quote = result.indicators?.quote?.[0];
  const opens = quote?.open ?? [];
  const highs = quote?.high ?? [];
  const lows = quote?.low ?? [];
  const closes = quote?.close ?? [];
  const volumes = quote?.volume ?? [];

  const points: YahooChartPoint[] = [];

  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const close = closes[i];
    if (typeof ts !== 'number' || typeof close !== 'number' || !Number.isFinite(close)) {
      continue;
    }

    const open = typeof opens[i] === 'number' && Number.isFinite(opens[i]) ? (opens[i] as number) : close;
    const high = typeof highs[i] === 'number' && Number.isFinite(highs[i]) ? (highs[i] as number) : Math.max(open, close);
    const low = typeof lows[i] === 'number' && Number.isFinite(lows[i]) ? (lows[i] as number) : Math.min(open, close);
    const volume = typeof volumes[i] === 'number' && Number.isFinite(volumes[i]) ? (volumes[i] as number) : 0;

    points.push({
      timestamp: ts * 1000,
      date: new Date(ts * 1000).toISOString(),
      open,
      high,
      low,
      close,
      volume,
    });
  }

  return points;
}

const app = express();
app.use(express.json());

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'laju-saham-api' });
});

// Search tickers via Yahoo Finance
app.get('/api/stock/search', async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!q || q.length > 40) {
    res.status(400).json({ error: 'Kata kunci pencarian tidak valid.' });
    return;
  }

  try {
    const url = `${YAHOO_CHART_HOST}/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`;
    const data = await fetchYahooJson<{
      quotes?: Array<{
        symbol?: string;
        shortname?: string;
        longname?: string;
        exchange?: string;
        quoteType?: string;
      }>;
    }>(url);

    const quotes = (data.quotes ?? [])
      .filter((item) => item.symbol && (item.quoteType === 'EQUITY' || item.quoteType === 'ETF' || item.quoteType === 'INDEX'))
      .slice(0, 8)
      .map((item) => ({
        symbol: item.symbol ?? '',
        name: item.longname || item.shortname || item.symbol || '',
        exchange: item.exchange || '',
        type: item.quoteType || 'EQUITY',
      }));

    res.json({ quotes });
  } catch {
    res.status(502).json({ error: 'Gagal mencari ticker di Yahoo Finance.' });
  }
});

// Real-time / intraday chart endpoint
app.get('/api/stock/realtime/:ticker', async (req: Request, res: Response) => {
  const rawTicker = typeof req.params.ticker === 'string' ? req.params.ticker : '';
  const ticker = sanitizeTicker(rawTicker);
  if (!ticker) {
    res.status(400).json({ error: 'Kode ticker saham tidak valid.' });
    return;
  }

  const range = typeof req.query.range === 'string' && ALLOWED_RANGES.has(req.query.range) ? req.query.range : '1d';
  const interval = typeof req.query.interval === 'string' && ALLOWED_INTERVALS.has(req.query.interval) ? req.query.interval : '1m';

  try {
    const url = `${YAHOO_CHART_HOST}/v8/finance/chart/${encodeURIComponent(ticker)}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}&includePrePost=false`;
    const data = await fetchYahooJson<YahooChartResponse>(url);

    const result = data.chart?.result?.[0];
    if (!result || data.chart?.error) {
      res.status(404).json({
        error: `Data saham '${ticker}' tidak ditemukan. Tips: Tambahkan '.JK' di belakang kode saham Indonesia (misal: BBRI.JK).`,
      });
      return;
    }

    const meta = result.meta ?? {};
    const points = parseChartPoints(result);

    res.setHeader('Cache-Control', 's-maxage=3, stale-while-revalidate=5');
    res.json({
      meta: {
        symbol: meta.symbol || ticker,
        name: meta.longName || meta.shortName || ticker,
        currency: meta.currency || (ticker.endsWith('.JK') ? 'IDR' : 'USD'),
        exchange: meta.fullExchangeName || meta.exchangeName || '',
        regularMarketPrice: meta.regularMarketPrice ?? (points.length > 0 ? points[points.length - 1].close : 0),
        previousClose: meta.chartPreviousClose ?? meta.previousClose ?? (points.length > 0 ? points[0].open : 0),
        dayHigh: meta.regularMarketDayHigh ?? null,
        dayLow: meta.regularMarketDayLow ?? null,
        volume: meta.regularMarketVolume ?? null,
        marketTime: meta.regularMarketTime ? meta.regularMarketTime * 1000 : Date.now(),
        marketState: meta.marketState || 'REGULAR',
      },
      points,
      fetchedAt: Date.now(),
    });
  } catch {
    res.status(502).json({
      error: `Terjadi kesalahan saat mengambil data real-time untuk ${ticker}.`,
    });
  }
});

// Historical monthly simulation endpoint matching the Python yfinance logic
app.get('/api/stock/simulate/:ticker', async (req: Request, res: Response) => {
  const rawTicker = typeof req.params.ticker === 'string' ? req.params.ticker : '';
  const ticker = sanitizeTicker(rawTicker);
  if (!ticker) {
    res.status(400).json({ error: 'Kode ticker saham tidak valid.' });
    return;
  }

  const monthsRaw = Number(req.query.months);
  if (!Number.isInteger(monthsRaw) || monthsRaw < 1 || monthsRaw > 600) {
    res.status(400).json({ error: 'Jangka waktu minimal adalah 1 bulan dan maksimal 600 bulan.' });
    return;
  }

  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - monthsRaw);
    const period1 = Math.floor(startDate.getTime() / 1000);

    const url = `${YAHOO_CHART_HOST}/v8/finance/chart/${encodeURIComponent(ticker)}?period1=${period1}&period2=${nowSec}&interval=1mo`;
    const data = await fetchYahooJson<YahooChartResponse>(url);

    const result = data.chart?.result?.[0];
    if (!result || data.chart?.error) {
      res.status(404).json({
        error: `Data saham '${ticker}' tidak ditemukan atau riwayat waktunya terlalu pendek. Tips: Tambahkan '.JK' di belakang kode saham Indonesia (misal: BBRI.JK).`,
      });
      return;
    }

    const points = parseChartPoints(result);
    if (points.length < 2) {
      res.status(422).json({
        error: `Data saham '${ticker}' memiliki riwayat waktu terlalu pendek (kurang dari 2 titik bulan) untuk periode ${monthsRaw} bulan.`,
      });
      return;
    }

    const meta = result.meta ?? {};
    res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');
    res.json({
      meta: {
        symbol: meta.symbol || ticker,
        name: meta.longName || meta.shortName || ticker,
        currency: meta.currency || (ticker.endsWith('.JK') ? 'IDR' : 'USD'),
        exchange: meta.fullExchangeName || meta.exchangeName || '',
        regularMarketPrice: meta.regularMarketPrice ?? points[points.length - 1].close,
      },
      points,
      monthsRequested: monthsRaw,
      fetchedAt: Date.now(),
    });
  } catch {
    res.status(502).json({
      error: `Terjadi kesalahan saat mengambil data historis untuk ${ticker}.`,
    });
  }
});

export default app;
