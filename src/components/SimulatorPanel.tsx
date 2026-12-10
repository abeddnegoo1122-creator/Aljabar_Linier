import React, { useEffect, useRef, useState } from 'react';
import { Calculator, Loader2, Search } from 'lucide-react';
import type { SearchQuote, SimulationInput } from '../types/stock';

interface SimulatorPanelProps {
  initialInput: SimulationInput;
  currency: string;
  isLoading: boolean;
  error: string | null;
  onRunSimulation: (input: SimulationInput) => void;
}

const POPULAR_TICKERS = [
  { symbol: 'BBCA.JK', label: 'BBCA.JK' },
  { symbol: 'BBRI.JK', label: 'BBRI.JK' },
  { symbol: 'TLKM.JK', label: 'TLKM.JK' },
  { symbol: 'AAPL', label: 'AAPL' },
  { symbol: 'NVDA', label: 'NVDA' },
];

export const SimulatorPanel: React.FC<SimulatorPanelProps> = ({
  initialInput,
  currency,
  isLoading,
  error,
  onRunSimulation,
}) => {
  const [ticker, setTicker] = useState(initialInput.ticker);
  const [depositStr, setDepositStr] = useState(String(initialInput.depositAwal));
  const [tahun, setTahun] = useState(initialInput.tahun);
  const [bulan, setBulan] = useState(initialInput.bulan);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Autocomplete search state
  const [searchResults, setSearchResults] = useState<SearchQuote[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [searching, setSearching] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setTicker(initialInput.ticker);
    setDepositStr(String(initialInput.depositAwal));
    setTahun(initialInput.tahun);
    setBulan(initialInput.bulan);
  }, [initialInput.ticker, initialInput.depositAwal, initialInput.tahun, initialInput.bulan]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleTickerSearch = async (query: string) => {
    const clean = query.toUpperCase();
    setTicker(clean);
    if (clean.trim().length < 2) {
      setSearchResults([]);
      setShowDropdown(false);
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(`/api/stock/search?q=${encodeURIComponent(clean.trim())}`);
      if (res.ok) {
        const data = (await res.json()) as { quotes: SearchQuote[] };
        setSearchResults(data.quotes || []);
        setShowDropdown(true);
      }
    } catch {
      // Ignore transient autocomplete error
    } finally {
      setSearching(false);
    }
  };

  const selectPresetTicker = (sym: string) => {
    setTicker(sym);
    setShowDropdown(false);
    // Adjust sensible default deposit when switching between IDX (.JK) and US stocks
    const isIdr = sym.endsWith('.JK');
    const currentDeposit = Number(depositStr) || 0;
    let nextDeposit = currentDeposit;
    if (isIdr && currentDeposit < 100000) {
      nextDeposit = 10000000;
      setDepositStr('10000000');
    } else if (!isIdr && currentDeposit >= 500000) {
      nextDeposit = 1000;
      setDepositStr('1000');
    }

    const totalBulan = tahun * 12 + bulan;
    if (nextDeposit > 0 && totalBulan >= 1) {
      onRunSimulation({
        ticker: sym,
        depositAwal: nextDeposit,
        tahun,
        bulan,
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTicker = ticker.trim().toUpperCase();
    const depositVal = Number(depositStr);

    if (!cleanedTicker) {
      setValidationError('Masukkan kode ticker saham terlebih dahulu.');
      return;
    }
    if (!Number.isFinite(depositVal) || depositVal <= 0) {
      setValidationError('Deposit awal harus lebih dari 0.');
      return;
    }
    if (!Number.isInteger(tahun) || !Number.isInteger(bulan) || tahun < 0 || bulan < 0) {
      setValidationError('Jangka waktu tahun dan bulan tidak boleh negatif.');
      return;
    }
    const totalBulan = tahun * 12 + bulan;
    if (totalBulan <= 0) {
      setValidationError('Jangka waktu minimal adalah 1 bulan.');
      return;
    }

    setValidationError(null);
    setShowDropdown(false);
    onRunSimulation({
      ticker: cleanedTicker,
      depositAwal: depositVal,
      tahun,
      bulan,
    });
  };

  const totalBulan = Math.max(0, (Number(tahun) || 0) * 12 + (Number(bulan) || 0));
  const isIndonesianStock = ticker.trim().toUpperCase().endsWith('.JK') || currency === 'IDR';
  const depositPresets = isIndonesianStock
    ? [
        { label: '10 Jt', value: 10000000 },
        { label: '50 Jt', value: 50000000 },
        { label: '100 Jt', value: 100000000 },
      ]
    : [
        { label: '$1.000', value: 1000 },
        { label: '$5.000', value: 5000 },
        { label: '$10.000', value: 10000 },
      ];

  return (
    <aside
      id="simulasi"
      aria-label="Panel Kalkulator Simulasi Saham"
      className="flex h-full flex-col justify-between rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5"
    >
      <div>
        <div className="border-b border-[var(--border-hairline)] pb-3.5">
          <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
            Kalkulator Simulasi Saham
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
            Hitung proyeksi nilai investasi berdasarkan data historis aktual dari Yahoo Finance.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Ticker Input with Autocomplete */}
          <div ref={dropdownRef} className="relative">
            <label
              htmlFor="ticker-input"
              className="block text-xs font-semibold text-[var(--text-primary)]"
            >
              Kode Ticker Saham
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                id="ticker-input"
                type="text"
                value={ticker}
                onChange={(e) => handleTickerSearch(e.target.value)}
                onFocus={() => {
                  if (searchResults.length > 0) setShowDropdown(true);
                }}
                placeholder="Contoh: BBCA.JK, TLKM.JK, AAPL"
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] py-2.5 pl-9 pr-9 font-mono text-sm font-semibold uppercase text-[var(--text-primary)] placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              {searching && (
                <Loader2
                  className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[var(--text-muted)]"
                  aria-hidden="true"
                />
              )}
            </div>

            {showDropdown && searchResults.length > 0 && (
              <ul className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] py-1 shadow-lg">
                {searchResults.map((item) => (
                  <li key={item.symbol}>
                    <button
                      type="button"
                      onClick={() => selectPresetTicker(item.symbol)}
                      className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-[var(--bg-surface-hover)]"
                    >
                      <span className="font-mono font-semibold text-[var(--text-primary)]">
                        {item.symbol}
                      </span>
                      <span className="ml-3 truncate text-[var(--text-secondary)]">
                        {item.name}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {/* Quick Ticker Presets */}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {POPULAR_TICKERS.map((pt) => (
                <button
                  key={pt.symbol}
                  type="button"
                  onClick={() => selectPresetTicker(pt.symbol)}
                  className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    ticker.trim().toUpperCase() === pt.symbol
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                      : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {pt.label}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-[var(--text-secondary)]">
              Tips: Gunakan akhiran <span className="font-mono font-medium">.JK</span> untuk saham Bursa Efek Indonesia.
            </p>
          </div>

          {/* Initial Deposit Input */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="deposit-input"
                className="block text-xs font-semibold text-[var(--text-primary)]"
              >
                Modal Deposit Awal ({isIndonesianStock ? 'Rp' : '$'})
              </label>
              <div className="flex items-center gap-1">
                {depositPresets.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setDepositStr(String(preset.value))}
                    className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="deposit-input"
              type="number"
              min="1"
              step="any"
              value={depositStr}
              onChange={(e) => setDepositStr(e.target.value)}
              placeholder="10000000"
              className="mt-1.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2.5 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          {/* Historical Timeframe: Years + Months */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="tahun-input"
                className="block text-xs font-semibold text-[var(--text-primary)]"
              >
                Jangka Waktu (Tahun)
              </label>
              <input
                id="tahun-input"
                type="number"
                min="0"
                max="40"
                value={tahun}
                onChange={(e) => setTahun(Math.max(0, parseInt(e.target.value || '0', 10)))}
                className="mt-1.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2.5 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="bulan-input"
                className="block text-xs font-semibold text-[var(--text-primary)]"
              >
                Tambahan (Bulan)
              </label>
              <input
                id="bulan-input"
                type="number"
                min="0"
                max="11"
                value={bulan}
                onChange={(e) => setBulan(Math.max(0, Math.min(11, parseInt(e.target.value || '0', 10))))}
                className="mt-1.5 w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2.5 font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-lg bg-[var(--bg-subtle)]/70 px-3 py-2 text-xs text-[var(--text-secondary)]">
            <span>Total Periode Simulasi</span>
            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {totalBulan} Bulan
            </span>
          </div>

          {(validationError || error) && (
            <div
              role="alert"
              className="rounded-lg border border-[var(--loss)]/40 bg-[var(--loss)]/10 px-3 py-2.5 text-xs text-[var(--loss)]"
            >
              {validationError || error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-primary)] whitespace-nowrap"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Mengambil Data...</span>
              </>
            ) : (
              <>
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>Hitung Simulasi Saham</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Formula Note */}
      <div className="mt-5 border-t border-[var(--border-hairline)] pt-3.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
        Perhitungan menggunakan interval penutupan bulanan (<span className="font-mono">1mo</span>) serta pemantauan harga live untuk estimasi portofolio terkini.
      </div>
    </aside>
  );
};
