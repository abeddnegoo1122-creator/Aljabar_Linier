import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart2,
  Pause,
  Play,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  ChartPoint,
  RealtimeRangeOption,
  RealtimeStockResponse,
  SimulationResult,
} from '../types/stock';
import {
  formatCompactNumber,
  formatCurrency,
  formatMonthYear,
  formatPercent,
  formatTimeLabel,
} from '../utils/simulationMath';

export const REALTIME_RANGES: RealtimeRangeOption[] = [
  { id: '1d', label: '1H (1m)', range: '1d', interval: '1m' },
  { id: '5d', label: '5H (5m)', range: '5d', interval: '5m' },
  { id: '1mo', label: '1B (1j)', range: '1mo', interval: '1h' },
  { id: '1y', label: '1T (1h)', range: '1y', interval: '1d' },
];

type ChartDisplayMode = 'realtime' | 'simulation';
type ChartVisualType = 'area' | 'candle';

interface RealtimeStockChartProps {
  realtimeData: RealtimeStockResponse | null;
  realtimeLoading: boolean;
  realtimeError: string | null;
  simulationResult: SimulationResult | null;
  simulationLoading: boolean;
  selectedRange: RealtimeRangeOption;
  onRangeChange: (opt: RealtimeRangeOption) => void;
  isLiveStreaming: boolean;
  onToggleLiveStreaming: () => void;
  onManualRefresh: () => void;
  lastUpdatedAt: number | null;
}

export const RealtimeStockChart: React.FC<RealtimeStockChartProps> = ({
  realtimeData,
  realtimeLoading,
  realtimeError,
  simulationResult,
  simulationLoading,
  selectedRange,
  onRangeChange,
  isLiveStreaming,
  onToggleLiveStreaming,
  onManualRefresh,
  lastUpdatedAt,
}) => {
  const [displayMode, setDisplayMode] = useState<ChartDisplayMode>('realtime');
  const [visualType, setVisualType] = useState<ChartVisualType>('area');
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 820, height: 420 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = w < 640 ? 310 : 420;
        setSize({ width: w, height: h });
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Reset hover when switching datasets
  useEffect(() => {
    setHoverIndex(null);
  }, [displayMode, selectedRange.id, realtimeData?.meta.symbol, simulationResult?.ticker]);

  const currency =
    realtimeData?.meta.currency ?? simulationResult?.currency ?? 'IDR';
  const symbol =
    realtimeData?.meta.symbol ?? simulationResult?.ticker ?? 'BBCA.JK';
  const companyName =
    realtimeData?.meta.name ?? simulationResult?.name ?? 'Memuat data saham...';
  const exchangeName =
    realtimeData?.meta.exchange ?? simulationResult?.exchange ?? '';

  // Live ticker price calculations
  const livePrice = realtimeData?.meta.regularMarketPrice ?? 0;
  const previousClose = realtimeData?.meta.previousClose ?? livePrice;
  const dayChangeNominal = livePrice - previousClose;
  const dayChangePct =
    previousClose > 0 ? (dayChangeNominal / previousClose) * 100 : 0;
  const isPositiveDay = dayChangeNominal >= 0;

  // Build active points depending on displayMode
  const activeSeries = useMemo(() => {
    if (displayMode === 'simulation' && simulationResult) {
      return {
        points: simulationResult.breakdown.map((row) => ({
          timestamp: row.timestamp,
          label: row.dateLabel,
          open: simulationResult.jumlahUnit * row.open,
          high: simulationResult.jumlahUnit * row.high,
          low: simulationResult.jumlahUnit * row.low,
          close: row.portfolioValue,
          rawPrice: row.close,
          volume: row.volume,
        })),
        baseline: simulationResult.depositAwal,
        baselineLabel: 'Modal Awal',
        isPositive: simulationResult.selisihNominal >= 0,
        isCurrency: true,
      };
    }

    const pts: ChartPoint[] = realtimeData?.points ?? [];
    const base =
      realtimeData?.meta.previousClose ?? (pts.length > 0 ? pts[0].open : 0);
    const latest =
      pts.length > 0 ? pts[pts.length - 1].close : livePrice;

    return {
      points: pts.map((pt) => ({
        timestamp: pt.timestamp,
        label: formatTimeLabel(pt.timestamp, selectedRange.range),
        open: pt.open,
        high: pt.high,
        low: pt.low,
        close: pt.close,
        rawPrice: pt.close,
        volume: pt.volume,
      })),
      baseline: base,
      baselineLabel: 'Penutupan Sblm',
      isPositive: latest >= base,
      isCurrency: true,
    };
  }, [displayMode, simulationResult, realtimeData, selectedRange.range, livePrice]);

  // SVG Layout Geometry
  const pad = { top: 24, right: 86, bottom: 34, left: 16 };
  const chartW = Math.max(120, size.width - pad.left - pad.right);
  const chartH = Math.max(160, size.height - pad.top - pad.bottom);
  const pricePlotH = chartH * 0.82;
  const volPlotH = chartH * 0.14;
  const volTopY = pad.top + chartH - volPlotH;

  const geometry = useMemo(() => {
    const pts = activeSeries.points;
    if (pts.length === 0) return null;

    let minVal = Infinity;
    let maxVal = -Infinity;
    let maxVol = 0;

    for (const p of pts) {
      if (visualType === 'candle') {
        if (p.low < minVal) minVal = p.low;
        if (p.high > maxVal) maxVal = p.high;
      } else {
        if (p.close < minVal) minVal = p.close;
        if (p.close > maxVal) maxVal = p.close;
      }
      if (p.volume > maxVol) maxVol = p.volume;
    }

    if (activeSeries.baseline > 0) {
      minVal = Math.min(minVal, activeSeries.baseline);
      maxVal = Math.max(maxVal, activeSeries.baseline);
    }

    if (maxVal === minVal) {
      const delta = maxVal === 0 ? 1 : maxVal * 0.02;
      maxVal += delta;
      minVal -= delta;
    }

    const rangePad = (maxVal - minVal) * 0.08;
    const yMin = minVal - rangePad;
    const yMax = maxVal + rangePad;
    const ySpan = yMax - yMin;

    const getX = (i: number) => {
      if (pts.length === 1) return pad.left + chartW / 2;
      return pad.left + (i / (pts.length - 1)) * chartW;
    };

    const getY = (val: number) => {
      return pad.top + ((yMax - val) / ySpan) * pricePlotH;
    };

    const linePath = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(2)} ${getY(p.close).toFixed(2)}`)
      .join(' ');

    const areaPath =
      pts.length > 0
        ? `${linePath} L ${getX(pts.length - 1).toFixed(2)} ${(pad.top + pricePlotH).toFixed(2)} L ${getX(0).toFixed(2)} ${(pad.top + pricePlotH).toFixed(2)} Z`
        : '';

    const yTicks = Array.from({ length: 5 }, (_, idx) => {
      const ratio = idx / 4;
      const value = yMax - ratio * ySpan;
      const y = pad.top + ratio * pricePlotH;
      return { value, y };
    });

    const xTickIndices: number[] = [];
    const tickCount = size.width < 560 ? 4 : 6;
    if (pts.length <= tickCount) {
      for (let i = 0; i < pts.length; i++) xTickIndices.push(i);
    } else {
      for (let t = 0; t < tickCount; t++) {
        xTickIndices.push(Math.round((t / (tickCount - 1)) * (pts.length - 1)));
      }
    }

    const baselineY =
      activeSeries.baseline > 0 ? getY(activeSeries.baseline) : null;

    const candleWidth = Math.max(
      2,
      Math.min(14, (chartW / Math.max(pts.length, 1)) * 0.64)
    );

    return {
      pts,
      yMin,
      yMax,
      maxVol,
      getX,
      getY,
      linePath,
      areaPath,
      yTicks,
      xTickIndices,
      baselineY,
      candleWidth,
    };
  }, [activeSeries, visualType, chartW, pricePlotH, pad.left, pad.top, size.width]);

  const handlePointerMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!geometry || geometry.pts.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.clientX - rect.left - pad.left;
    const clamped = Math.max(0, Math.min(chartW, relX));
    const idx = Math.round(
      (clamped / chartW) * (geometry.pts.length - 1)
    );
    setHoverIndex(Math.max(0, Math.min(geometry.pts.length - 1, idx)));
  };

  const handleTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    if (!geometry || geometry.pts.length === 0 || !e.touches[0]) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = e.touches[0].clientX - rect.left - pad.left;
    const clamped = Math.max(0, Math.min(chartW, relX));
    const idx = Math.round(
      (clamped / chartW) * (geometry.pts.length - 1)
    );
    setHoverIndex(Math.max(0, Math.min(geometry.pts.length - 1, idx)));
  };

  const activePoint =
    geometry && hoverIndex !== null
      ? geometry.pts[hoverIndex]
      : geometry && geometry.pts.length > 0
      ? geometry.pts[geometry.pts.length - 1]
      : null;

  const strokeColor = activeSeries.isPositive ? 'var(--profit)' : 'var(--loss)';
  const gradientId =
    displayMode === 'simulation' ? 'simGradient' : 'rtGradient';

  const isLoadingCurrent =
    displayMode === 'realtime'
      ? realtimeLoading && !realtimeData
      : simulationLoading && !simulationResult;

  const formattedLastSync = lastUpdatedAt
    ? new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date(lastUpdatedAt))
    : '--:--:--';

  return (
    <section
      id="grafik-live"
      aria-label="Display Utama Grafik Real-Time Saham"
      className="flex flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]"
    >
      {/* Top Quote Header */}
      <div className="flex flex-col gap-4 border-b border-[var(--border-hairline)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1 className="font-display text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
              {symbol}
            </h1>
            <span className="text-sm text-[var(--text-secondary)]">
              {companyName}
            </span>
            {exchangeName && (
              <>
                <span aria-hidden="true" className="text-[var(--text-muted)]">
                  ·
                </span>
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {exchangeName} · {currency}
                </span>
              </>
            )}
          </div>

          <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="font-mono text-2xl font-bold tracking-tight text-[var(--text-primary)] tabular-nums sm:text-3xl">
              {livePrice > 0 ? formatCurrency(livePrice, currency) : '—'}
            </span>
            {livePrice > 0 && (
              <span
                className={`inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
                  isPositiveDay
                    ? 'text-[var(--profit)]'
                    : 'text-[var(--loss)]'
                }`}
              >
                {isPositiveDay ? (
                  <TrendingUp className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-4 w-4" aria-hidden="true" />
                )}
                {dayChangeNominal >= 0 ? '+' : ''}
                {formatCurrency(dayChangeNominal, currency)} ({formatPercent(dayChangePct)})
              </span>
            )}
            <span className="text-xs text-[var(--text-secondary)]">
              Diperbarui {formattedLastSync}
            </span>
          </div>
        </div>

        {/* Live Stream Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-2 border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 px-3 py-1.5 rounded-lg text-xs text-[var(--text-primary)]">
            {isLiveStreaming && (
              <span
                className="h-2 w-2 rounded-full bg-[var(--profit)] animate-pulse"
                aria-hidden="true"
              />
            )}
            <span className="font-medium whitespace-nowrap">
              {isLiveStreaming ? 'Live Stream 5d' : 'Stream Dijeda'}
            </span>
          </div>

          <button
            type="button"
            onClick={onToggleLiveStreaming}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] whitespace-nowrap shrink-0"
            title={isLiveStreaming ? 'Jeda pembaruan otomatis' : 'Aktifkan pembaruan otomatis'}
          >
            {isLiveStreaming ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Jeda</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lanjut</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onManualRefresh}
            disabled={realtimeLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 whitespace-nowrap shrink-0"
            title="Muat ulang harga terbaru"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${realtimeLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Segarkan</span>
          </button>
        </div>
      </div>

      {/* Mode & Timeframe Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/45 px-5 py-2.5">
        {/* Display Mode Switcher */}
        <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
          <button
            type="button"
            onClick={() => setDisplayMode('realtime')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              displayMode === 'realtime'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Grafik Real-Time</span>
          </button>
          <button
            type="button"
            onClick={() => setDisplayMode('simulation')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              displayMode === 'simulation'
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Kurva Simulasi Historis</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Range Selector (for Real-Time mode) */}
          {displayMode === 'realtime' ? (
            <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
              {REALTIME_RANGES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onRangeChange(opt)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedRange.id === opt.id
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          ) : (
            simulationResult && (
              <div className="text-xs font-medium text-[var(--text-secondary)]">
                Periode {simulationResult.tahun} Thn {simulationResult.bulan} Bln ({simulationResult.totalBulan} bulan)
              </div>
            )
          )}

          {/* Chart Type Toggle (Area vs Candlestick) */}
          <div className="flex items-center gap-1 rounded-lg bg-[var(--bg-subtle)] p-1">
            <button
              type="button"
              onClick={() => setVisualType('area')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                visualType === 'area'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Garis Area
            </button>
            <button
              type="button"
              onClick={() => setVisualType('candle')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                visualType === 'candle'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              Lilin OHLC
            </button>
          </div>
        </div>
      </div>

      {/* Live Crosshair Telemetry Readout Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-[var(--border-hairline)]/70 px-5 py-2 text-xs text-[var(--text-secondary)]">
        {activePoint ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums">
              <span className="font-sans font-medium text-[var(--text-primary)]">
                {activePoint.label}
              </span>
              <span>
                O: <strong className="text-[var(--text-primary)]">{formatCurrency(activePoint.open, currency)}</strong>
              </span>
              <span>
                H: <strong className="text-[var(--text-primary)]">{formatCurrency(activePoint.high, currency)}</strong>
              </span>
              <span>
                L: <strong className="text-[var(--text-primary)]">{formatCurrency(activePoint.low, currency)}</strong>
              </span>
              <span>
                C: <strong className="text-[var(--text-primary)]">{formatCurrency(activePoint.close, currency)}</strong>
              </span>
              {activePoint.volume > 0 && (
                <span>
                  Vol: <strong className="text-[var(--text-primary)]">{formatCompactNumber(activePoint.volume)}</strong>
                </span>
              )}
            </div>
            {displayMode === 'simulation' && simulationResult && (
              <div className="font-mono tabular-nums">
                Harga Saham:{' '}
                <strong className="text-[var(--text-primary)]">
                  {formatCurrency(activePoint.rawPrice, currency)}
                </strong>
                <span aria-hidden="true" className="mx-2 text-[var(--text-muted)]">
                  ·
                </span>
                Selisih:{' '}
                <strong
                  className={
                    activePoint.close - simulationResult.depositAwal >= 0
                      ? 'text-[var(--profit)]'
                      : 'text-[var(--loss)]'
                  }
                >
                  {activePoint.close - simulationResult.depositAwal >= 0 ? '+' : ''}
                  {formatCurrency(activePoint.close - simulationResult.depositAwal, currency)}
                </strong>
              </div>
            )}
          </>
        ) : (
          <span>Arahkan kursor pada grafik untuk memeriksa detail titik harga.</span>
        )}
      </div>

      {/* Main Chart Viewport */}
      <div ref={containerRef} className="relative w-full px-2 py-3 select-none">
        {isLoadingCurrent ? (
          <div className="flex h-[360px] sm:h-[420px] flex-col items-center justify-center gap-3 text-sm text-[var(--text-secondary)]">
            <RefreshCw className="h-6 w-6 animate-spin text-[var(--text-muted)]" aria-hidden="true" />
            <span>Mengambil data pasar langsung dari Yahoo Finance...</span>
          </div>
        ) : realtimeError && displayMode === 'realtime' && (!realtimeData || realtimeData.points.length === 0) ? (
          <div className="flex h-[360px] sm:h-[420px] flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="max-w-md text-sm text-[var(--loss)]">{realtimeError}</p>
            <button
              type="button"
              onClick={onManualRefresh}
              className="rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              Coba Lagi
            </button>
          </div>
        ) : !geometry || geometry.pts.length === 0 ? (
          <div className="flex h-[360px] sm:h-[420px] flex-col items-center justify-center gap-2 px-6 text-center text-sm text-[var(--text-secondary)]">
            <span>Belum ada titik grafik tersedia untuk rentang ini.</span>
          </div>
        ) : (
          <svg
            width={size.width}
            height={size.height}
            viewBox={`0 0 ${size.width} ${size.height}`}
            className="block w-full overflow-visible cursor-crosshair"
            onMouseMove={handlePointerMove}
            onMouseLeave={() => setHoverIndex(null)}
            onTouchMove={handleTouchMove}
            onTouchEnd={() => setHoverIndex(null)}
            role="img"
            aria-label={`Grafik ${displayMode === 'realtime' ? 'Real-Time' : 'Simulasi'} untuk ${symbol}`}
          >
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.14" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal Y-Axis Gridlines & Labels */}
            {geometry.yTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={pad.left}
                  y1={tick.y}
                  x2={pad.left + chartW}
                  y2={tick.y}
                  stroke="var(--chart-grid)"
                  strokeWidth="1"
                />
                <text
                  x={pad.left + chartW + 8}
                  y={tick.y + 4}
                  fill="var(--text-secondary)"
                  className="font-mono text-[11px] tabular-nums"
                >
                  {currency === 'IDR'
                    ? formatCompactNumber(tick.value)
                    : tick.value.toFixed(2)}
                </text>
              </g>
            ))}

            {/* Baseline Dashed Line (Previous Close or Initial Deposit) */}
            {geometry.baselineY !== null &&
              geometry.baselineY >= pad.top &&
              geometry.baselineY <= pad.top + pricePlotH && (
                <g>
                  <line
                    x1={pad.left}
                    y1={geometry.baselineY}
                    x2={pad.left + chartW}
                    y2={geometry.baselineY}
                    stroke="var(--chart-baseline)"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                  <rect
                    x={pad.left + 6}
                    y={geometry.baselineY - 18}
                    width={activeSeries.baselineLabel.length * 6.5 + 12}
                    height={16}
                    rx={4}
                    fill="var(--accent-primary)"
                    opacity="0.92"
                  />
                  <text
                    x={pad.left + 12}
                    y={geometry.baselineY - 7}
                    fill="var(--accent-contrast)"
                    className="text-[10px] font-medium"
                  >
                    {activeSeries.baselineLabel}
                  </text>
                </g>
              )}

            {/* Volume Bars along Bottom */}
            {geometry.maxVol > 0 &&
              geometry.pts.map((p, i) => {
                const barH = (p.volume / geometry.maxVol) * volPlotH;
                const x = geometry.getX(i);
                const w = Math.max(1.5, geometry.candleWidth * 0.85);
                const isUp = p.close >= p.open;
                return (
                  <rect
                    key={`vol-${i}`}
                    x={x - w / 2}
                    y={volTopY + volPlotH - barH}
                    width={w}
                    height={barH}
                    fill={isUp ? 'var(--profit)' : 'var(--loss)'}
                    opacity="0.18"
                  />
                );
              })}

            {/* Area/Line Plot OR Candlestick Plot */}
            {visualType === 'area' ? (
              <>
                <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
                <path
                  d={geometry.linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            ) : (
              geometry.pts.map((p, i) => {
                const x = geometry.getX(i);
                const yOpen = geometry.getY(p.open);
                const yClose = geometry.getY(p.close);
                const yHigh = geometry.getY(p.high);
                const yLow = geometry.getY(p.low);
                const isUp = p.close >= p.open;
                const color = isUp ? 'var(--profit)' : 'var(--loss)';
                const bodyTop = Math.min(yOpen, yClose);
                const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

                return (
                  <g key={`candle-${i}`}>
                    <line
                      x1={x}
                      y1={yHigh}
                      x2={x}
                      y2={yLow}
                      stroke={color}
                      strokeWidth="1.25"
                    />
                    <rect
                      x={x - geometry.candleWidth / 2}
                      y={bodyTop}
                      width={geometry.candleWidth}
                      height={bodyH}
                      fill={color}
                      rx={1}
                    />
                  </g>
                );
              })
            )}

            {/* Latest Live Price Endpoint Pulse (Strictly for Live Real-Time Stream) */}
            {displayMode === 'realtime' && geometry.pts.length > 0 && (
              <g>
                {isLiveStreaming && (
                  <circle
                    cx={geometry.getX(geometry.pts.length - 1)}
                    cy={geometry.getY(geometry.pts[geometry.pts.length - 1].close)}
                    r="8"
                    fill={strokeColor}
                    opacity="0.2"
                  >
                    <animate
                      attributeName="r"
                      values="4;11;4"
                      dur="2s"
                      repeatCount="indefinite"
                    />
                    <animate
                      attributeName="opacity"
                      values="0.3;0.05;0.3"
                      dur="2s"
                      repeatCount="indefinite"
                    />
                  </circle>
                )}
                <circle
                  cx={geometry.getX(geometry.pts.length - 1)}
                  cy={geometry.getY(geometry.pts[geometry.pts.length - 1].close)}
                  r="4"
                  fill={strokeColor}
                  stroke="var(--bg-surface)"
                  strokeWidth="1.5"
                />
              </g>
            )}

            {/* X-Axis Timestamps */}
            {geometry.xTickIndices.map((ptIdx) => {
              const pt = geometry.pts[ptIdx];
              if (!pt) return null;
              const x = geometry.getX(ptIdx);
              const label =
                displayMode === 'simulation'
                  ? formatMonthYear(pt.timestamp)
                  : formatTimeLabel(pt.timestamp, selectedRange.range);
              return (
                <text
                  key={`xtick-${ptIdx}`}
                  x={x}
                  y={size.height - 10}
                  textAnchor="middle"
                  fill="var(--text-secondary)"
                  className="font-mono text-[10px] tabular-nums"
                >
                  {label}
                </text>
              );
            })}

            {/* Interactive Hover Crosshair */}
            {hoverIndex !== null && geometry.pts[hoverIndex] && (
              <g>
                <line
                  x1={geometry.getX(hoverIndex)}
                  y1={pad.top}
                  x2={geometry.getX(hoverIndex)}
                  y2={pad.top + chartH}
                  stroke="var(--chart-baseline)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={pad.left}
                  y1={geometry.getY(geometry.pts[hoverIndex].close)}
                  x2={pad.left + chartW}
                  y2={geometry.getY(geometry.pts[hoverIndex].close)}
                  stroke="var(--chart-baseline)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={geometry.getX(hoverIndex)}
                  cy={geometry.getY(geometry.pts[hoverIndex].close)}
                  r="5"
                  fill={strokeColor}
                  stroke="var(--bg-surface)"
                  strokeWidth="2"
                />
                {/* Right-axis highlighted price tag */}
                <rect
                  x={pad.left + chartW + 2}
                  y={geometry.getY(geometry.pts[hoverIndex].close) - 10}
                  width={pad.right - 4}
                  height={20}
                  rx={4}
                  fill="var(--accent-primary)"
                />
                <text
                  x={pad.left + chartW + 8}
                  y={geometry.getY(geometry.pts[hoverIndex].close) + 4}
                  fill="var(--accent-contrast)"
                  className="font-mono text-[10px] font-semibold tabular-nums"
                >
                  {currency === 'IDR'
                    ? formatCompactNumber(geometry.pts[hoverIndex].close)
                    : geometry.pts[hoverIndex].close.toFixed(2)}
                </text>
              </g>
            )}
          </svg>
        )}
      </div>

      {/* Subtle Market High / Low / Volume Strip */}
      <div className="grid grid-cols-2 gap-4 border-t border-[var(--border-hairline)] px-5 py-3 text-xs sm:grid-cols-4">
        <div>
          <span className="text-[var(--text-secondary)]">Tertinggi Harian</span>
          <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
            {realtimeData?.meta.dayHigh
              ? formatCurrency(realtimeData.meta.dayHigh, currency)
              : '—'}
          </p>
        </div>
        <div>
          <span className="text-[var(--text-secondary)]">Terendah Harian</span>
          <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
            {realtimeData?.meta.dayLow
              ? formatCurrency(realtimeData.meta.dayLow, currency)
              : '—'}
          </p>
        </div>
        <div>
          <span className="text-[var(--text-secondary)]">Penutupan Sebelumnya</span>
          <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
            {previousClose > 0 ? formatCurrency(previousClose, currency) : '—'}
          </p>
        </div>
        <div>
          <span className="text-[var(--text-secondary)]">Volume Pasar</span>
          <p className="mt-0.5 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
            {realtimeData?.meta.volume
              ? formatCompactNumber(realtimeData.meta.volume)
              : '—'}
          </p>
        </div>
      </div>
    </section>
  );
};
