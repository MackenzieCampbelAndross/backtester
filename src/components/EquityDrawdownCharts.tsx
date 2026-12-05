import React, { useMemo, useRef, useState } from 'react';
import type { EquityPoint } from '../engine/backtester';

interface EquityDrawdownChartsProps {
  curve: EquityPoint[];
}

export const EquityDrawdownCharts: React.FC<EquityDrawdownChartsProps> = ({
  curve,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 840;
  const height = 400;
  const pad = { top: 20, right: 20, bottom: 32, left: 68 };
  const plotW = width - pad.left - pad.right;
  const eqHeight = 210;
  const gap = 30;
  const ddTop = pad.top + eqHeight + gap;
  const ddHeight = height - ddTop - pad.bottom;

  const {
    eqPath,
    benchPath,
    eqAreaPath,
    ddPath,
    ddAreaPath,
    minEq,
    maxEq,
    minDd,
    eqTicks,
    ddTicks,
    xIndices,
  } = useMemo(() => {
    if (curve.length === 0) {
      return {
        eqPath: '',
        benchPath: '',
        eqAreaPath: '',
        ddPath: '',
        ddAreaPath: '',
        minEq: 0,
        maxEq: 100,
        minDd: -0.2,
        eqTicks: [0],
        ddTicks: [0, -0.1, -0.2],
        xIndices: [] as number[],
      };
    }

    const eqVals = curve.flatMap((p) => [p.equity, p.benchmark]);
    let minE = Math.min(...eqVals);
    let maxE = Math.max(...eqVals);
    const eMargin = Math.max(100, (maxE - minE) * 0.1);
    minE -= eMargin;
    maxE += eMargin;

    const minD = Math.min(-0.02, ...curve.map((p) => p.drawdown)) * 1.15;

    const toX = (i: number) =>
      pad.left + (i / Math.max(1, curve.length - 1)) * plotW;
    const toEqY = (v: number) =>
      pad.top + ((maxE - v) / (maxE - minE || 1)) * eqHeight;
    const toDdY = (d: number) =>
      ddTop + ((0 - d) / (0 - minD || 1)) * ddHeight;

    const eqPts = curve.map((p, i) => `${toX(i).toFixed(1)},${toEqY(p.equity).toFixed(1)}`);
    const benchPts = curve.map(
      (p, i) => `${toX(i).toFixed(1)},${toEqY(p.benchmark).toFixed(1)}`
    );
    const ddPts = curve.map((p, i) => `${toX(i).toFixed(1)},${toDdY(p.drawdown).toFixed(1)}`);

    const firstX = toX(0).toFixed(1);
    const lastX = toX(curve.length - 1).toFixed(1);
    const eqBaseY = (pad.top + eqHeight).toFixed(1);
    const ddZeroY = ddTop.toFixed(1);

    const eTicks: number[] = [];
    for (let i = 0; i <= 4; i++) {
      eTicks.push(minE + (i / 4) * (maxE - minE));
    }

    const dTicks = [0, minD * 0.5, minD];

    const xCount = Math.min(5, curve.length - 1);
    const xIdxs: number[] = [];
    for (let i = 0; i <= xCount; i++) {
      xIdxs.push(Math.round((i / Math.max(1, xCount)) * (curve.length - 1)));
    }

    return {
      eqPath: `M ${eqPts.join(' L ')}`,
      benchPath: `M ${benchPts.join(' L ')}`,
      eqAreaPath: `M ${firstX},${eqBaseY} L ${eqPts.join(' L ')} L ${lastX},${eqBaseY} Z`,
      ddPath: `M ${ddPts.join(' L ')}`,
      ddAreaPath: `M ${firstX},${ddZeroY} L ${ddPts.join(' L ')} L ${lastX},${ddZeroY} Z`,
      minEq: minE,
      maxEq: maxE,
      minDd: minD,
      eqTicks: eTicks,
      ddTicks: dTicks,
      xIndices: xIdxs,
    };
  }, [curve, plotW, eqHeight, ddTop, ddHeight]);

  const toX = (i: number) =>
    pad.left + (i / Math.max(1, curve.length - 1)) * plotW;
  const toEqY = (v: number) =>
    pad.top + ((maxEq - v) / (maxEq - minEq || 1)) * eqHeight;
  const toDdY = (d: number) =>
    ddTop + ((0 - d) / (0 - minDd || 1)) * ddHeight;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current || curve.length === 0) return;
    const rect = svgRef.current.getBoundingClientRect();
    const scaleX = width / rect.width;
    const mouseX = (e.clientX - rect.left) * scaleX;
    const ratio = (mouseX - pad.left) / plotW;
    if (ratio < 0 || ratio > 1) {
      setHoverIdx(null);
      return;
    }
    const idx = Math.min(
      curve.length - 1,
      Math.max(0, Math.round(ratio * (curve.length - 1)))
    );
    setHoverIdx(idx);
  };

  const hovered = hoverIdx !== null ? curve[hoverIdx] : null;

  const fmtDollar = (v: number) => {
    if (Math.abs(v) >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
    if (Math.abs(v) >= 1000) return `$${(v / 1000).toFixed(1)}k`;
    return `$${v.toFixed(0)}`;
  };

  return (
    <div className="w-full select-none">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded bg-emerald-400" />
            Strategy Equity
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t-2 border-dashed border-slate-400" />
            Equal-Weight Benchmark
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-3 rounded-sm bg-rose-500/40" />
            Underwater Drawdown
          </span>
        </div>

        {hovered && (
          <div className="font-mono-num flex flex-wrap items-center gap-3 rounded-md border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-xs">
            <span className="text-slate-300">{hovered.date}</span>
            <span className="text-emerald-400">
              Strat: <strong>${hovered.equity.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
            </span>
            <span className="text-slate-400">
              Bench: <strong>${hovered.benchmark.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
            </span>
            <span className="text-rose-400">
              DD: <strong>{(hovered.drawdown * 100).toFixed(2)}%</strong>
            </span>
          </div>
        )}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        className="w-full overflow-visible rounded-lg border border-slate-800/80 bg-[#0b101b]"
      >
        <defs>
          <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
          </linearGradient>
          <linearGradient id="ddGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.38" />
          </linearGradient>
        </defs>

        {/* Equity gridlines */}
        {eqTicks.map((tick, idx) => {
          const y = toEqY(tick);
          return (
            <g key={`eq-y-${idx}`}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="#1e293b"
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="font-mono-num fill-slate-500 text-[11px]"
              >
                {fmtDollar(tick)}
              </text>
            </g>
          );
        })}

        {/* Drawdown gridlines */}
        {ddTicks.map((tick, idx) => {
          const y = toDdY(tick);
          return (
            <g key={`dd-y-${idx}`}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke={idx === 0 ? '#334155' : '#1e293b'}
                strokeWidth="1"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                className="font-mono-num fill-slate-500 text-[10px]"
              >
                {(tick * 100).toFixed(1)}%
              </text>
            </g>
          );
        })}

        {/* X-axis date labels */}
        {xIndices.map((idx) => {
          const x = toX(idx);
          return (
            <text
              key={`x-${idx}`}
              x={x}
              y={height - 10}
              textAnchor="middle"
              className="font-mono-num fill-slate-500 text-[10px]"
            >
              {curve[idx]?.date ?? ''}
            </text>
          );
        })}

        {/* Equity curves */}
        {eqAreaPath && <path d={eqAreaPath} fill="url(#eqGrad)" />}
        {benchPath && (
          <path
            d={benchPath}
            fill="none"
            stroke="#64748b"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
        )}
        {eqPath && (
          <path
            d={eqPath}
            fill="none"
            stroke="#10b981"
            strokeWidth="2.1"
            strokeLinejoin="round"
          />
        )}

        {/* Underwater drawdown */}
        {ddAreaPath && <path d={ddAreaPath} fill="url(#ddGrad)" />}
        {ddPath && (
          <path
            d={ddPath}
            fill="none"
            stroke="#f43f5e"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        )}

        {/* Synchronized Hover Crosshair */}
        {hoverIdx !== null && hovered && (
          <g>
            <line
              x1={toX(hoverIdx)}
              y1={pad.top}
              x2={toX(hoverIdx)}
              y2={ddTop + ddHeight}
              stroke="#38bdf8"
              strokeWidth="1"
              strokeOpacity="0.6"
            />
            <circle
              cx={toX(hoverIdx)}
              cy={toEqY(hovered.equity)}
              r={4}
              fill="#10b981"
              stroke="#090d16"
              strokeWidth="1.5"
            />
            <circle
              cx={toX(hoverIdx)}
              cy={toDdY(hovered.drawdown)}
              r={3.5}
              fill="#f43f5e"
              stroke="#090d16"
              strokeWidth="1.5"
            />
          </g>
        )}
      </svg>
    </div>
  );
};
