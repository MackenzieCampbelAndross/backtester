import React from 'react';
import type { CorrelationMatrix } from '../engine/backtester';

interface CorrelationMatrixCardProps {
  correlation: CorrelationMatrix;
}

export const CorrelationMatrixCard: React.FC<CorrelationMatrixCardProps> = ({
  correlation,
}) => {
  const { symbols, matrix } = correlation;

  const cellColor = (val: number, isDiag: boolean) => {
    if (isDiag) return 'bg-slate-800/80 text-slate-300';
    if (val >= 0.6) return 'bg-emerald-500/25 text-emerald-200';
    if (val >= 0.2) return 'bg-emerald-500/10 text-emerald-300';
    if (val <= -0.3) return 'bg-rose-500/25 text-rose-200';
    if (val < 0) return 'bg-rose-500/10 text-rose-300';
    return 'bg-slate-900/80 text-slate-300';
  };

  return (
    <div className="rounded-xl border border-slate-800/90 bg-slate-900/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-100">
          Asset Correlation Matrix
        </h3>
        <span className="text-[11px] text-slate-500">Daily Returns (Pearson)</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-center text-xs">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-[11px] font-medium text-slate-500">
                Asset
              </th>
              {symbols.map((sym) => (
                <th
                  key={sym}
                  className="font-mono-num p-1.5 text-[11px] font-semibold text-slate-300"
                >
                  {sym}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {symbols.map((rowSym, i) => (
              <tr key={rowSym}>
                <td className="font-mono-num p-1.5 text-left text-[11px] font-semibold text-slate-300">
                  {rowSym}
                </td>
                {matrix[i].map((val, j) => (
                  <td key={`${i}-${j}`} className="p-1">
                    <div
                      className={`font-mono-num rounded-md px-2 py-1.5 text-[11px] font-medium ${cellColor(
                        val,
                        i === j
                      )}`}
                    >
                      {val.toFixed(2)}
                    </div>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
