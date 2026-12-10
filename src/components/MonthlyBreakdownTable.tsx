import React, { useMemo, useState } from 'react';
import { Download, History, Trash2 } from 'lucide-react';
import type { SavedSimulationEntry, SimulationResult } from '../types/stock';
import {
  exportSimulationCsv,
  formatCurrency,
  formatPercent,
} from '../utils/simulationMath';

interface MonthlyBreakdownTableProps {
  result: SimulationResult | null;
  history: SavedSimulationEntry[];
  onLoadHistory: (entry: SavedSimulationEntry) => void;
  onClearHistory: () => void;
}

type RowFilter = 'all' | 'profit' | 'loss';

export const MonthlyBreakdownTable: React.FC<MonthlyBreakdownTableProps> = ({
  result,
  history,
  onLoadHistory,
  onClearHistory,
}) => {
  const [filter, setFilter] = useState<RowFilter>('all');
  const [showAllRows, setShowAllRows] = useState(false);

  const filteredRows = useMemo(() => {
    if (!result) return [];
    if (filter === 'profit') {
      return result.breakdown.filter((r) => r.profitLossNominal >= 0);
    }
    if (filter === 'loss') {
      return result.breakdown.filter((r) => r.profitLossNominal < 0);
    }
    return result.breakdown;
  }, [result, filter]);

  const visibleRows = showAllRows ? filteredRows : filteredRows.slice(0, 12);

  return (
    <div className="space-y-8">
      {/* Rincian Pergerakan Bulanan */}
      <section
        id="rincian"
        aria-label="Tabel Rincian Pergerakan Bulanan"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="flex flex-col gap-3 border-b border-[var(--border-hairline)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[var(--text-primary)] sm:text-lg">
              Rincian Pergerakan Bulanan
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {result
                ? `Data historis penutupan bulanan ${result.ticker} untuk ${result.breakdown.length} titik observasi.`
                : 'Jalankan simulasi untuk melihat rincian performa per bulan.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === 'all'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Semua
              </button>
              <button
                type="button"
                onClick={() => setFilter('profit')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === 'profit'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Bulan Untung
              </button>
              <button
                type="button"
                onClick={() => setFilter('loss')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === 'loss'
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Bulan Rugi
              </button>
            </div>

            {result && (
              <button
                type="button"
                onClick={() => exportSimulationCsv(result)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Unduh CSV</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          {!result || visibleRows.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-[var(--text-secondary)]">
              {result
                ? 'Tidak ada bulan yang sesuai dengan filter pilihan ini.'
                : 'Belum ada data rincian simulasi.'}
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 text-[var(--text-secondary)]">
                  <th className="px-5 py-2.5 font-semibold">Periode</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Harga Tutup</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Perubahan / Bln</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Nilai Portofolio</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Selisih vs Modal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]/60">
                {visibleRows.map((row) => {
                  const isRowUp = row.monthlyChangePct >= 0;
                  const isNetUp = row.profitLossNominal >= 0;
                  return (
                    <tr
                      key={row.index}
                      className="transition-colors hover:bg-[var(--bg-surface-hover)]"
                    >
                      <td className="px-5 py-2.5 font-medium text-[var(--text-primary)] whitespace-nowrap">
                        <span className="mr-2 font-mono text-[var(--text-muted)] tabular-nums">
                          {String(row.index).padStart(2, '0')}
                        </span>
                        {row.dateLabel}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                        {formatCurrency(row.close, result.currency)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right font-mono font-medium tabular-nums whitespace-nowrap ${
                          row.index === 1
                            ? 'text-[var(--text-muted)]'
                            : isRowUp
                            ? 'text-[var(--profit)]'
                            : 'text-[var(--loss)]'
                        }`}
                      >
                        {row.index === 1 ? 'Awal' : formatPercent(row.monthlyChangePct)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums whitespace-nowrap">
                        {formatCurrency(row.portfolioValue, result.currency)}
                      </td>
                      <td
                        className={`px-5 py-2.5 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                          isNetUp
                            ? 'text-[var(--profit)]'
                            : 'text-[var(--loss)]'
                        }`}
                      >
                        {row.profitLossNominal >= 0 ? '+' : ''}
                        {formatCurrency(row.profitLossNominal, result.currency)} (
                        {formatPercent(row.profitLossPct)})
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {filteredRows.length > 12 && (
          <div className="border-t border-[var(--border-hairline)] px-5 py-3 text-center">
            <button
              type="button"
              onClick={() => setShowAllRows((prev) => !prev)}
              className="text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              {showAllRows
                ? 'Tampilkan Ringkas (12 Bulan Pertama)'
                : `Tampilkan Semua (${filteredRows.length} Bulan)`}
            </button>
          </div>
        )}
      </section>

      {/* Riwayat Simulasi Lokal */}
      <section
        id="riwayat"
        aria-label="Riwayat Simulasi Saham"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--text-secondary)]" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              Riwayat Simulasi Terakhir
            </h2>
          </div>
          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--loss)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hapus Riwayat</span>
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-[var(--text-secondary)]">
            Riwayat simulasi Anda akan tersimpan otomatis di peramban setelah menjalankan kalkulasi.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]/60">
            {history.map((item) => {
              const isUp = item.status === 'UNTUNG';
              const isDown = item.status === 'RUGI';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onLoadHistory(item)}
                  className="flex w-full flex-col gap-2 px-5 py-3.5 text-left transition-colors hover:bg-[var(--bg-surface-hover)] sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-bold text-[var(--text-primary)]">
                        {item.ticker}
                      </span>
                      <span className="text-xs text-[var(--text-secondary)]">
                        {item.name}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--text-secondary)] tabular-nums">
                      Modal {formatCurrency(item.depositAwal, item.currency)} · {item.tahun} Thn {item.bulan} Bln
                    </div>
                  </div>
                  <div className="flex items-baseline gap-4 font-mono tabular-nums">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {formatCurrency(item.nilaiAkhir, item.currency)}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        isUp
                          ? 'text-[var(--profit)]'
                          : isDown
                          ? 'text-[var(--loss)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {item.status} ({formatPercent(item.persentaseTotal)})
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
