import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Play,
  Upload,
  X,
  Cpu,
  AlertCircle,
} from 'lucide-react';
import {
  parseOhlcvCsv,
  type AssetSeries,
  type BacktestConfig,
  type BacktestResult,
  type MarketRegime,
  type StrategyType,
} from './engine/backtester';
import { runBacktestAsync } from './engine/runBacktestAsync';
import { EquityDrawdownCharts } from './components/EquityDrawdownCharts';
import { RiskMetricsGrid } from './components/RiskMetricsGrid';
import { CorrelationMatrixCard } from './components/CorrelationMatrixCard';

const DEFAULT_CONFIG: BacktestConfig = {
  regime: 'bull',
  days: 504,
  seed: 42,
  initialCapital: 100000,
  strategy: 'momentum',
  allocations: {
    EQ_US: 25,
    TECH: 25,
    BOND: 25,
    GOLD: 25,
  },
  fastSma: 20,
  slowSma: 60,
  momentumLookback: 63,
  rebalancePeriod: 21,
  targetVol: 0.12,
  riskFreeRate: 0.04,
  feeBps: 5,
};

const REGIMES: { key: MarketRegime; label: string }[] = [
  { key: 'bull', label: 'Bull Trend' },
  { key: 'bear', label: 'Bear Market' },
  { key: 'high_vol', label: 'High-Vol Cluster' },
  { key: 'mean_reverting', label: 'Mean-Reverting' },
];

const STRATEGIES: { key: StrategyType; label: string; desc: string }[] = [
  {
    key: 'equal_weight',
    label: 'Equal-Weight Buy & Hold',
    desc: 'Target weights with optional periodic drift rebalancing.',
  },
  {
    key: 'sma_crossover',
    label: 'SMA Crossover',
    desc: 'Trend-following fast vs. slow moving average filter per asset.',
  },
  {
    key: 'momentum',
    label: 'Momentum Rebalance',
    desc: 'Rotates into top-performing positive-momentum assets.',
  },
  {
    key: 'vol_targeting',
    label: 'Volatility Targeting',
    desc: 'Scales portfolio exposure inversely to trailing 20d realized vol.',
  },
];

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function App() {
  const [config, setConfig] = useState<BacktestConfig>(DEFAULT_CONFIG);
  const [customAssets, setCustomAssets] = useState<AssetSeries[] | undefined>(
    undefined
  );
  const [csvName, setCsvName] = useState<string | null>(null);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [running, setRunning] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const executeBacktest = useCallback(
    async (cfg: BacktestConfig, assets?: AssetSeries[]) => {
      setRunning(true);
      try {
        const res = await runBacktestAsync(cfg, assets);
        setResult(res);
      } finally {
        setRunning(false);
      }
    },
    []
  );

  useEffect(() => {
    void executeBacktest(config, customAssets);
  }, [config, customAssets, executeBacktest]);

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);
    try {
      const text = await file.text();
      const parsed = parseOhlcvCsv(text, file.name);
      const nextAlloc: Record<string, number> = {};
      parsed.forEach((a) => {
        nextAlloc[a.symbol] = Math.round(100 / parsed.length);
      });
      setCustomAssets(parsed);
      setCsvName(file.name);
      setConfig((prev) => ({ ...prev, allocations: nextAlloc }));
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to parse CSV.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const clearCustomCsv = () => {
    setCustomAssets(undefined);
    setCsvName(null);
    setCsvError(null);
    setConfig((prev) => ({
      ...prev,
      allocations: DEFAULT_CONFIG.allocations,
    }));
  };

  const handleExportJson = () => {
    if (!result) return;
    downloadBlob(
      JSON.stringify(result, null, 2),
      `backtest-${result.config.strategy}-${Date.now()}.json`,
      'application/json'
    );
  };

  const handleExportCsv = () => {
    if (!result) return;
    const header = 'Date,StrategyEquity,BenchmarkEquity,Drawdown,DailyReturn';
    const rows = result.equityCurve.map(
      (p) =>
        `${p.date},${p.equity},${p.benchmark},${p.drawdown},${p.dailyReturn}`
    );
    downloadBlob(
      [header, ...rows].join('\n'),
      `equity-curve-${result.config.strategy}-${Date.now()}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const assetSymbols = customAssets
    ? customAssets.map((a) => a.symbol)
    : Object.keys(DEFAULT_CONFIG.allocations);

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-[#090d16]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-400">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-semibold tracking-tight text-white">
                Portfolio Backtester &amp; Risk Engine
              </h1>
              <p className="text-xs text-slate-400">
                Deterministic Multi-Asset Simulation &amp; Historical VaR Analytics
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300">
              <Cpu className={`h-3 w-3 ${running ? 'animate-spin text-emerald-400' : 'text-emerald-400'}`} />
              {running ? 'Computing...' : 'Worker Ready'}
            </span>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={!result}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-40"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={!result}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800 disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5 text-cyan-400" />
              Export JSON
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Configurator */}
          <aside className="space-y-4 lg:col-span-4">
            {/* Market Data / Regime */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">
                  Market Universe
                </h2>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-emerald-500/50 hover:text-emerald-300">
                  <Upload className="h-3 w-3" />
                  Upload CSV
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    onChange={handleCsvUpload}
                    className="hidden"
                  />
                </label>
              </div>

              {csvError && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{csvError}</span>
                </div>
              )}

              {csvName ? (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                  <span className="truncate font-medium">CSV: {csvName}</span>
                  <button
                    type="button"
                    onClick={clearCustomCsv}
                    className="ml-2 rounded p-0.5 text-emerald-300 hover:bg-emerald-500/20"
                    title="Revert to synthetic market"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    {REGIMES.map((r) => (
                      <button
                        key={r.key}
                        type="button"
                        onClick={() =>
                          setConfig((c) => ({ ...c, regime: r.key }))
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                          config.regime === r.key
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        Trading Days
                      </label>
                      <input
                        type="number"
                        min={60}
                        max={2520}
                        step={21}
                        value={config.days}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            days: Math.max(60, Math.min(2520, Number(e.target.value) || 252)),
                          }))
                        }
                        className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-400">
                        PRNG Seed
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={999999}
                        value={config.seed}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            seed: Math.max(1, Number(e.target.value) || 1),
                          }))
                        }
                        className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Strategy & Parameters */}
            <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4 space-y-3">
              <h2 className="text-sm font-semibold text-slate-100">
                Strategy Configurator
              </h2>

              <div>
                <label className="mb-1 block text-[11px] text-slate-400">
                  Strategy Model
                </label>
                <select
                  value={config.strategy}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      strategy: e.target.value as StrategyType,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-2 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  {STRATEGIES.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-slate-500">
                  {STRATEGIES.find((s) => s.key === config.strategy)?.desc}
                </p>
              </div>

              {config.strategy === 'sma_crossover' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Fast SMA (d)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={config.fastSma}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          fastSma: Math.max(2, Number(e.target.value) || 10),
                        }))
                      }
                      className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Slow SMA (d)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={250}
                      value={config.slowSma}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          slowSma: Math.max(5, Number(e.target.value) || 50),
                        }))
                      }
                      className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {config.strategy === 'momentum' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Lookback (d)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={252}
                      value={config.momentumLookback}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          momentumLookback: Math.max(5, Number(e.target.value) || 63),
                        }))
                      }
                      className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Rebalance (d)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={126}
                      value={config.rebalancePeriod}
                      onChange={(e) =>
                        setConfig((c) => ({
                          ...c,
                          rebalancePeriod: Math.max(1, Number(e.target.value) || 21),
                        }))
                      }
                      className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {config.strategy === 'vol_targeting' && (
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <label className="text-slate-400">Target Annual Vol</label>
                    <span className="font-mono-num text-emerald-300">
                      {(config.targetVol * 100).toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={35}
                    step={1}
                    value={config.targetVol * 100}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        targetVol: Number(e.target.value) / 100,
                      }))
                    }
                    className="h-1.5 w-full cursor-pointer accent-emerald-400"
                  />
                </div>
              )}

              <div className="grid grid-cols-3 gap-2.5 pt-1">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    Capital ($)
                  </label>
                  <input
                    type="number"
                    min={1000}
                    step={10000}
                    value={config.initialCapital}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        initialCapital: Math.max(1000, Number(e.target.value) || 100000),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    Fee (bps)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={config.feeBps}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        feeBps: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-slate-400">
                    Rf Rate (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={15}
                    step={0.5}
                    value={Number((config.riskFreeRate * 100).toFixed(2))}
                    onChange={(e) =>
                      setConfig((c) => ({
                        ...c,
                        riskFreeRate: Math.max(0, (Number(e.target.value) || 0) / 100),
                      }))
                    }
                    className="font-mono-num w-full rounded-lg border border-slate-700/80 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Target Allocations */}
              <div className="pt-2">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-300">
                    Target Asset Weights
                  </span>
                  <span className="text-[11px] text-slate-500">Auto-normalized</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {assetSymbols.map((sym) => (
                    <div
                      key={sym}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5"
                    >
                      <span className="font-mono-num text-xs font-medium text-slate-300">
                        {sym}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={config.allocations[sym] ?? 25}
                        onChange={(e) =>
                          setConfig((c) => ({
                            ...c,
                            allocations: {
                              ...c.allocations,
                              [sym]: Math.max(0, Number(e.target.value) || 0),
                            },
                          }))
                        }
                        className="font-mono-num w-14 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-right text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => void executeBacktest(config, customAssets)}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                Run Backtest
              </button>
            </div>
          </aside>

          {/* Right Column: Metrics & Charts */}
          <div className="space-y-4 lg:col-span-8">
            {result && (
              <>
                <RiskMetricsGrid metrics={result.metrics} />

                <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4">
                  <EquityDrawdownCharts curve={result.equityCurve} />
                </div>

                <CorrelationMatrixCard correlation={result.correlation} />
              </>
            )}
          </div>
        </div>

        {/* Trade Log */}
        {result && (
          <section className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Execution Trade Log ({result.trades.length} fills)
                </h2>
                <p className="font-mono-num text-xs text-slate-400">
                  Total Fees Paid: ${result.metrics.totalFees.toFixed(2)} &middot; Daily Win Rate:{' '}
                  {(result.metrics.winRate * 100).toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="sticky top-0 bg-slate-900">
                  <tr className="border-b border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2 pr-3 font-medium">#</th>
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Asset</th>
                    <th className="py-2 pr-3 font-medium">Side</th>
                    <th className="py-2 pr-3 text-right font-medium">Shares</th>
                    <th className="py-2 pr-3 text-right font-medium">Price</th>
                    <th className="py-2 pr-3 text-right font-medium">Notional</th>
                    <th className="py-2 pr-3 text-right font-medium">Fee</th>
                    <th className="py-2 font-medium">Signal / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {result.trades.slice(0, 200).map((t) => (
                    <tr key={t.id} className="hover:bg-slate-800/30">
                      <td className="font-mono-num py-1.5 pr-3 text-slate-500">
                        {t.id}
                      </td>
                      <td className="font-mono-num py-1.5 pr-3 text-slate-300">
                        {t.date}
                      </td>
                      <td className="font-mono-num py-1.5 pr-3 font-medium text-slate-100">
                        {t.symbol}
                      </td>
                      <td className="py-1.5 pr-3">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            t.side === 'BUY'
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {t.side}
                        </span>
                      </td>
                      <td className="font-mono-num py-1.5 pr-3 text-right text-slate-300">
                        {t.shares.toFixed(2)}
                      </td>
                      <td className="font-mono-num py-1.5 pr-3 text-right text-slate-300">
                        ${t.price.toFixed(2)}
                      </td>
                      <td className="font-mono-num py-1.5 pr-3 text-right text-slate-200">
                        ${t.notional.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td className="font-mono-num py-1.5 pr-3 text-right text-slate-400">
                        ${t.fee.toFixed(2)}
                      </td>
                      <td className="py-1.5 text-slate-400">{t.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
