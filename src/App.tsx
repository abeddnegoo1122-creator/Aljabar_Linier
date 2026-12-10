import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Moon, Sun } from 'lucide-react';
import { MonthlyBreakdownTable } from './components/MonthlyBreakdownTable';
import {
  REALTIME_RANGES,
  RealtimeStockChart,
} from './components/RealtimeStockChart';
import { SimulationSummaryStrip } from './components/SimulationSummaryStrip';
import { SimulatorPanel } from './components/SimulatorPanel';
import type {
  RealtimeRangeOption,
  RealtimeStockResponse,
  SavedSimulationEntry,
  SimulationApiResponse,
  SimulationInput,
  SimulationResult,
} from './types/stock';
import { computeSimulation, exportSimulationCsv } from './utils/simulationMath';

const HISTORY_STORAGE_KEY = 'laju_saham_history_v1';
const THEME_STORAGE_KEY = 'laju_saham_theme_v1';

const DEFAULT_INPUT: SimulationInput = {
  ticker: 'BBCA.JK',
  depositAwal: 10000000,
  tahun: 3,
  bulan: 0,
};

export default function App() {
  const [activeInput, setActiveInput] = useState<SimulationInput>(DEFAULT_INPUT);
  const [selectedRange, setSelectedRange] = useState<RealtimeRangeOption>(
    REALTIME_RANGES[0]
  );

  // Real-time chart state
  const [realtimeData, setRealtimeData] = useState<RealtimeStockResponse | null>(
    null
  );
  const [realtimeLoading, setRealtimeLoading] = useState<boolean>(true);
  const [realtimeError, setRealtimeError] = useState<string | null>(null);
  const [isLiveStreaming, setIsLiveStreaming] = useState<boolean>(true);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);

  // Historical simulation state
  const [simApiData, setSimApiData] = useState<SimulationApiResponse | null>(
    null
  );
  const [simulationResult, setSimulationResult] =
    useState<SimulationResult | null>(null);
  const [simulationLoading, setSimulationLoading] = useState<boolean>(true);
  const [simulationError, setSimulationError] = useState<string | null>(null);

  // Local history & theme
  const [history, setHistory] = useState<SavedSimulationEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SavedSimulationEntry[]) : [];
    } catch {
      return [];
    }
  });

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage failure
    }
  }, [isDark]);

  const activeInputRef = useRef(activeInput);
  activeInputRef.current = activeInput;

  const fetchRealtime = useCallback(
    async (ticker: string, rangeOpt: RealtimeRangeOption, silent = false) => {
      if (!silent) setRealtimeLoading(true);
      try {
        const res = await fetch(
          `/api/stock/realtime/${encodeURIComponent(ticker)}?range=${encodeURIComponent(
            rangeOpt.range
          )}&interval=${encodeURIComponent(rangeOpt.interval)}`
        );
        const payload = (await res.json()) as RealtimeStockResponse & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            payload.error || 'Gagal memuat data grafik real-time.'
          );
        }
        setRealtimeData(payload);
        setRealtimeError(null);
        setLastUpdatedAt(Date.now());
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Gagal memuat data grafik real-time.';
        setRealtimeError(msg);
      } finally {
        if (!silent) setRealtimeLoading(false);
      }
    },
    []
  );

  const runSimulation = useCallback(
    async (input: SimulationInput, saveToHistory = true) => {
      setActiveInput(input);
      setSimulationLoading(true);
      setSimulationError(null);

      // Fetch both historical simulation and fresh real-time quote concurrently
      const totalBulan = input.tahun * 12 + input.bulan;
      const rtPromise = fetchRealtime(input.ticker, selectedRange, false);

      try {
        const res = await fetch(
          `/api/stock/simulate/${encodeURIComponent(
            input.ticker
          )}?months=${totalBulan}`
        );
        const payload = (await res.json()) as SimulationApiResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(
            payload.error || 'Gagal mengambil data historis saham.'
          );
        }

        setSimApiData(payload);
        const computed = computeSimulation(input, payload);
        setSimulationResult(computed);

        if (saveToHistory) {
          const entry: SavedSimulationEntry = {
            id: `${computed.ticker}-${Date.now()}`,
            ticker: computed.ticker,
            name: computed.name,
            currency: computed.currency,
            depositAwal: computed.depositAwal,
            tahun: computed.tahun,
            bulan: computed.bulan,
            nilaiAkhir: computed.nilaiAkhir,
            persentaseTotal: computed.persentaseTotal,
            cagrBulanan: computed.cagrBulanan,
            status: computed.status,
            savedAt: Date.now(),
          };
          setHistory((prev) => {
            const next = [entry, ...prev].slice(0, 8);
            try {
              localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
            } catch {
              // Ignore quota errors
            }
            return next;
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Terjadi kesalahan saat menghitung simulasi.';
        setSimulationError(msg);
      } finally {
        setSimulationLoading(false);
        await rtPromise;
      }
    },
    [fetchRealtime, selectedRange]
  );

  // Initial load on mount
  useEffect(() => {
    runSimulation(DEFAULT_INPUT, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-compute live valuation whenever realtimeData updates
  useEffect(() => {
    if (simApiData && realtimeData?.meta.regularMarketPrice) {
      setSimulationResult(
        computeSimulation(
          activeInputRef.current,
          simApiData,
          realtimeData.meta.regularMarketPrice
        )
      );
    }
  }, [realtimeData?.meta.regularMarketPrice, simApiData]);

  // 5-second real-time streaming interval
  useEffect(() => {
    if (!isLiveStreaming) return;
    const timer = window.setInterval(() => {
      fetchRealtime(activeInput.ticker, selectedRange, true);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [isLiveStreaming, activeInput.ticker, selectedRange, fetchRealtime]);

  const handleRangeChange = (opt: RealtimeRangeOption) => {
    setSelectedRange(opt);
    fetchRealtime(activeInput.ticker, opt, false);
  };

  const handleClearHistory = () => {
    setHistory([]);
    try {
      localStorage.removeItem(HISTORY_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleLoadHistory = (entry: SavedSimulationEntry) => {
    runSimulation(
      {
        ticker: entry.ticker,
        depositAwal: entry.depositAwal,
        tahun: entry.tahun,
        bulan: entry.bulan,
      },
      false
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <a
            href="#grafik-live"
            className="font-display text-lg font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0"
          >
            Laju Saham
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]">
            <a
              href="#grafik-live"
              className="hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Grafik Live
            </a>
            <a
              href="#simulasi"
              className="hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Kalkulator
            </a>
            <a
              href="#rincian"
              className="hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Rincian Bulanan
            </a>
            <a
              href="#riwayat"
              className="hover:text-[var(--text-primary)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Riwayat
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              disabled={!simulationResult}
              onClick={() => simulationResult && exportSimulationCsv(simulationResult)}
              className="inline-flex items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Container */}
      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Workspace Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span>Pasar Saham Global & BEI</span>
            <span aria-hidden="true">·</span>
            <span>Sumber Data: Yahoo Finance</span>
            <span aria-hidden="true">·</span>
            <span>Simulasi Investasi Historis & Grafik Real-Time</span>
          </div>

          <button
            type="button"
            onClick={() => setIsDark((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
            aria-label={isDark ? 'Ubah ke Mode Terang' : 'Ubah ke Mode Gelap'}
          >
            {isDark ? (
              <>
                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mode Terang Lembut</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mode Gelap Nyaman</span>
              </>
            )}
          </button>
        </div>

        {/* Hero Split: Main Real-Time Chart Display (Left ~70%) + Calculator Panel (Right ~30%) */}
        <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 xl:col-span-9">
            <RealtimeStockChart
              realtimeData={realtimeData}
              realtimeLoading={realtimeLoading}
              realtimeError={realtimeError}
              simulationResult={simulationResult}
              simulationLoading={simulationLoading}
              selectedRange={selectedRange}
              onRangeChange={handleRangeChange}
              isLiveStreaming={isLiveStreaming}
              onToggleLiveStreaming={() => setIsLiveStreaming((prev) => !prev)}
              onManualRefresh={() =>
                fetchRealtime(activeInput.ticker, selectedRange, false)
              }
              lastUpdatedAt={lastUpdatedAt}
            />
          </div>

          <div className="lg:col-span-4 xl:col-span-3 flex">
            <div className="w-full flex flex-col">
              <SimulatorPanel
                initialInput={activeInput}
                currency={
                  realtimeData?.meta.currency ??
                  simulationResult?.currency ??
                  'IDR'
                }
                isLoading={simulationLoading}
                error={simulationError}
                onRunSimulation={(nextInput) => runSimulation(nextInput, true)}
              />
            </div>
          </div>
        </div>

        {/* Full-Width 4-Column Simulation Summary Strip */}
        <SimulationSummaryStrip
          result={simulationResult}
          isLoading={simulationLoading}
        />

        {/* Monthly Breakdown & Saved Simulation History */}
        <MonthlyBreakdownTable
          result={simulationResult}
          history={history}
          onLoadHistory={handleLoadHistory}
          onClearHistory={handleClearHistory}
        />
      </main>

      <footer className="mt-10 border-t border-[var(--border-hairline)] bg-[var(--bg-surface)] py-6">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 text-xs text-[var(--text-secondary)] sm:flex-row sm:px-6 lg:px-8">
          <span>Laju Saham — Kalkulator Simulasi Investasi & Pemantau Grafik Saham</span>
          <span>Data pasar disediakan melalui Yahoo Finance. Simulasi bersifat edukatif.</span>
        </div>
      </footer>
    </div>
  );
}
