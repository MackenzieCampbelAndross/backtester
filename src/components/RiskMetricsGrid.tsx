import React from 'react';
import type { RiskMetrics } from '../engine/backtester';

interface RiskMetricsGridProps {
  metrics: RiskMetrics;
}

export const RiskMetricsGrid: React.FC<RiskMetricsGridProps> = ({ metrics }) => {
  const items = [
    {
      label: 'Total Return',
      value: `${metrics.totalReturn >= 0 ? '+' : ''}${(metrics.totalReturn * 100).toFixed(2)}%`,
      tone: metrics.totalReturn >= 0 ? 'text-emerald-400' : 'text-rose-400',
    },
    {
      label: 'CAGR',
      value: `${metrics.cagr >= 0 ? '+' : ''}${(metrics.cagr * 100).toFixed(2)}%`,
      tone: metrics.cagr >= 0 ? 'text-emerald-400' : 'text-rose-400',
    },
    {
      label: 'Sharpe Ratio',
      value: metrics.sharpeRatio.toFixed(2),
      tone:
        metrics.sharpeRatio >= 1
          ? 'text-emerald-400'
          : metrics.sharpeRatio >= 0
            ? 'text-amber-300'
            : 'text-rose-400',
    },
    {
      label: 'Sortino Ratio',
      value: metrics.sortinoRatio.toFixed(2),
      tone:
        metrics.sortinoRatio >= 1.2
          ? 'text-emerald-400'
          : metrics.sortinoRatio >= 0
            ? 'text-amber-300'
            : 'text-rose-400',
    },
    {
      label: 'Max Drawdown',
      value: `${(metrics.maxDrawdown * 100).toFixed(2)}%`,
      sub: `${metrics.maxDrawdownDays}d peak-to-rec`,
      tone: 'text-rose-400',
    },
    {
      label: 'Historical VaR (95%)',
      value: `-${(metrics.var95 * 100).toFixed(2)}%`,
      sub: 'Daily 5th pct',
      tone: 'text-amber-300',
    },
    {
      label: 'Historical VaR (99%)',
      value: `-${(metrics.var99 * 100).toFixed(2)}%`,
      sub: 'Daily 1st pct',
      tone: 'text-rose-400',
    },
    {
      label: 'Annualized Vol',
      value: `${(metrics.annualizedVol * 100).toFixed(2)}%`,
      sub: `Calmar ${metrics.calmarRatio.toFixed(2)}`,
      tone: 'text-slate-100',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((item) => (
        <div
          key={item.label}
          className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-3.5"
        >
          <div className="text-[11px] font-medium text-slate-400">{item.label}</div>
          <div className={`font-mono-num mt-1 text-lg font-semibold ${item.tone}`}>
            {item.value}
          </div>
          {item.sub && (
            <div className="font-mono-num mt-0.5 text-[10px] text-slate-500">
              {item.sub}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
