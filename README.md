# Portfolio Backtester & Risk Analytics Engine

Deterministic multi-asset portfolio backtesting and risk analytics workbench built with React, TypeScript, Vite, and Tailwind CSS v4.

## Features

- **Deterministic Simulation Engine (`src/engine/backtester.ts`)**: Seeded Mulberry32 PRNG + Box-Muller normal sampling executed off the main thread via Web Worker (`src/engine/backtest.worker.ts`).
- **Synthetic Regimes & CSV Upload**: Supports **Bull Trend**, **Bear Market**, **High-Vol Cluster**, and **Mean-Reverting** synthetic regimes, plus client-side **CSV OHLCV** or multi-asset price table uploads.
- **Quantitative Strategies**: **Equal-Weight Buy & Hold**, **SMA Crossover**, **Momentum Rebalance**, and **Volatility Targeting** with configurable transaction fees (bps) and risk-free rate.
- **Risk Analytics**: Computes **Total Return**, **CAGR**, **Sharpe Ratio**, **Sortino Ratio**, **Max Drawdown**, **Historical VaR (95% / 99%)**, **Calmar Ratio**, and **Asset Correlation Matrix**.
- **Interactive Charts & Export**: Synchronized SVG equity curve vs. equal-weight benchmark and underwater drawdown chart, execution trade log, and one-click CSV/JSON export.

## Development

```bash
npm install
npm run dev
npm run build
```
