import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { SimulationResult } from '../types/stock';
import {
  formatCurrency,
  formatNumber,
  formatPercent,
} from '../utils/simulationMath';

interface SimulationSummaryStripProps {
  result: SimulationResult | null;
  isLoading: boolean;
}

export const SimulationSummaryStrip: React.FC<SimulationSummaryStripProps> = ({
  result,
  isLoading,
}) => {
  if (isLoading && !result) {
    return (
      <section
        aria-label="Ringkasan Hasil Simulasi"
        className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4"
      >
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="p-5 animate-pulse">
            <div className="h-3.5 w-28 rounded bg-[var(--bg-subtle)]" />
            <div className="mt-3 h-7 w-40 rounded bg-[var(--bg-subtle)]" />
            <div className="mt-2 h-3.5 w-32 rounded bg-[var(--bg-subtle)]/70" />
          </div>
        ))}
      </section>
    );
  }

  if (!result) {
    return null;
  }

  const isProfit = result.status === 'UNTUNG';
  const isLoss = result.status === 'RUGI';
  const isLiveProfit = result.liveDiffNominal >= 0;

  return (
    <section
      aria-label="Ringkasan Hasil Simulasi"
      className="grid grid-cols-1 divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
    >
      {/* KPI 1: Nilai Akhir & Modal Awal */}
      <div className="p-5 sm:border-b sm:border-[var(--border-hairline)] lg:border-b-0">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Nilai Akhir Saham ({result.tahun} Thn {result.bulan} Bln)
        </span>
        <p className="mt-1.5 font-mono text-xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums sm:text-2xl">
          {formatCurrency(result.nilaiAkhir, result.currency)}
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
          Modal Awal:{' '}
          <span className="font-mono font-medium text-[var(--text-primary)]">
            {formatCurrency(result.depositAwal, result.currency)}
          </span>
        </p>
      </div>

      {/* KPI 2: Status & Nominal Keuntungan / Kerugian */}
      <div className="p-5 sm:border-b sm:border-l sm:border-[var(--border-hairline)] lg:border-b-0 lg:border-l-0">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[var(--text-secondary)]">
            Status Investasi
          </span>
          <span
            className={`inline-flex items-center gap-1 text-xs font-bold ${
              isProfit
                ? 'text-[var(--profit)]'
                : isLoss
                ? 'text-[var(--loss)]'
                : 'text-[var(--text-secondary)]'
            }`}
          >
            {isProfit ? (
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : isLoss ? (
              <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {result.status === 'UNTUNG'
              ? 'UNTUNG (Profit)'
              : result.status === 'RUGI'
              ? 'RUGI (Loss)'
              : 'IMPAS (Break Even)'}
          </span>
        </div>
        <p
          className={`mt-1.5 font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
            isProfit
              ? 'text-[var(--profit)]'
              : isLoss
              ? 'text-[var(--loss)]'
              : 'text-[var(--text-primary)]'
          }`}
        >
          {result.selisihNominal > 0 ? '+' : ''}
          {formatCurrency(result.selisihNominal, result.currency)}
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
          Persentase Total:{' '}
          <span
            className={`font-mono font-semibold ${
              isProfit
                ? 'text-[var(--profit)]'
                : isLoss
                ? 'text-[var(--loss)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {formatPercent(result.persentaseTotal)}
          </span>
        </p>
      </div>

      {/* KPI 3: Harga Awal -> Harga Akhir & Unit Saham */}
      <div className="p-5">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Pergerakan Harga & Kepemilikan
        </span>
        <div className="mt-1.5 flex items-baseline gap-2 font-mono text-base font-bold text-[var(--text-primary)] tabular-nums sm:text-lg">
          <span>{formatCurrency(result.hargaAwal, result.currency)}</span>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            →
          </span>
          <span>{formatCurrency(result.hargaAkhir, result.currency)}</span>
        </div>
        <p className="mt-1.5 text-xs text-[var(--text-secondary)] tabular-nums">
          Estimasi Unit:{' '}
          <span className="font-mono font-medium text-[var(--text-primary)]">
            {formatNumber(result.jumlahUnit, 4)} lembar
          </span>
        </p>
      </div>

      {/* KPI 4: CAGR Bulanan & Nilai Live Real-Time */}
      <div className="p-5 sm:border-l sm:border-[var(--border-hairline)] lg:border-l-0">
        <span className="text-xs font-medium text-[var(--text-secondary)]">
          Rata-rata / Bulan (CAGR) & Live
        </span>
        <p
          className={`mt-1.5 font-mono text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${
            result.cagrBulanan >= 0
              ? 'text-[var(--profit)]'
              : 'text-[var(--loss)]'
          }`}
        >
          {formatPercent(result.cagrBulanan)}
          <span className="ml-1.5 text-xs font-normal text-[var(--text-secondary)]">
            / bln
          </span>
        </p>
        <p className="mt-1 text-xs text-[var(--text-secondary)] tabular-nums">
          Valuasi Live:{' '}
          <span
            className={`font-mono font-semibold ${
              isLiveProfit
                ? 'text-[var(--profit)]'
                : 'text-[var(--loss)]'
            }`}
          >
            {formatCurrency(result.livePortfolioValue, result.currency)}
          </span>
        </p>
      </div>
    </section>
  );
};
