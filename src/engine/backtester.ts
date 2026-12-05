export type MarketRegime = 'bull' | 'bear' | 'high_vol' | 'mean_reverting';
export type StrategyType =
  | 'equal_weight'
  | 'sma_crossover'
  | 'momentum'
  | 'vol_targeting';

export interface AssetSeries {
  symbol: string;
  dates: string[];
  closes: number[];
}

export interface BacktestConfig {
  regime: MarketRegime;
  days: number;
  seed: number;
  initialCapital: number;
  strategy: StrategyType;
  allocations: Record<string, number>; // Target weights (0..1, normalized)
  fastSma: number;
  slowSma: number;
  momentumLookback: number;
  rebalancePeriod: number;
  targetVol: number; // Annualized decimal, e.g. 0.12
  riskFreeRate: number; // Annualized decimal, e.g. 0.04
  feeBps: number; // Transaction cost in basis points, e.g. 5
}

export interface EquityPoint {
  date: string;
  equity: number;
  benchmark: number;
  drawdown: number; // Negative fraction, e.g. -0.12 for -12%
  dailyReturn: number;
}

export interface TradeRecord {
  id: number;
  date: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  shares: number;
  price: number;
  notional: number;
  fee: number;
  reason: string;
}

export interface RiskMetrics {
  totalReturn: number;
  cagr: number;
  annualizedVol: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdown: number; // Negative fraction
  maxDrawdownDays: number;
  var95: number; // Positive daily loss % (e.g. 0.018 = 1.8% VaR)
  var99: number;
  calmarRatio: number;
  winRate: number;
  totalTrades: number;
  totalFees: number;
}

export interface CorrelationMatrix {
  symbols: string[];
  matrix: number[][];
}

export interface BacktestResult {
  config: BacktestConfig;
  assets: AssetSeries[];
  equityCurve: EquityPoint[];
  trades: TradeRecord[];
  metrics: RiskMetrics;
  correlation: CorrelationMatrix;
}

/**
 * Mulberry32 deterministic 32-bit PRNG.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Box-Muller standard normal sample from deterministic RNG.
 */
function sampleNormal(rng: () => number): number {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function generateTradingDates(count: number): string[] {
  const dates: string[] = [];
  const start = new Date(Date.UTC(2023, 0, 2));
  const cur = new Date(start);
  while (dates.length < count) {
    const day = cur.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(cur.toISOString().slice(0, 10));
    }
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

interface SyntheticAssetSpec {
  symbol: string;
  startPrice: number;
  drift: number;
  vol: number;
  marketBeta: number;
  meanRevertSpeed?: number;
}

const REGIME_SPECS: Record<MarketRegime, SyntheticAssetSpec[]> = {
  bull: [
    { symbol: 'EQ_US', startPrice: 400, drift: 0.16, vol: 0.15, marketBeta: 0.9 },
    { symbol: 'TECH', startPrice: 320, drift: 0.22, vol: 0.21, marketBeta: 0.85 },
    { symbol: 'BOND', startPrice: 105, drift: 0.04, vol: 0.09, marketBeta: -0.3 },
    { symbol: 'GOLD', startPrice: 185, drift: 0.07, vol: 0.13, marketBeta: 0.15 },
  ],
  bear: [
    { symbol: 'EQ_US', startPrice: 400, drift: -0.16, vol: 0.26, marketBeta: 0.92 },
    { symbol: 'TECH', startPrice: 320, drift: -0.24, vol: 0.34, marketBeta: 0.9 },
    { symbol: 'BOND', startPrice: 105, drift: 0.05, vol: 0.12, marketBeta: -0.35 },
    { symbol: 'GOLD', startPrice: 185, drift: 0.06, vol: 0.16, marketBeta: 0.05 },
  ],
  high_vol: [
    { symbol: 'EQ_US', startPrice: 400, drift: 0.03, vol: 0.36, marketBeta: 0.88 },
    { symbol: 'TECH', startPrice: 320, drift: 0.05, vol: 0.45, marketBeta: 0.86 },
    { symbol: 'BOND', startPrice: 105, drift: 0.02, vol: 0.18, marketBeta: -0.2 },
    { symbol: 'GOLD', startPrice: 185, drift: 0.04, vol: 0.24, marketBeta: 0.2 },
  ],
  mean_reverting: [
    { symbol: 'EQ_US', startPrice: 400, drift: 0.04, vol: 0.18, marketBeta: 0.75, meanRevertSpeed: 2.2 },
    { symbol: 'TECH', startPrice: 320, drift: 0.05, vol: 0.25, marketBeta: 0.7, meanRevertSpeed: 2.5 },
    { symbol: 'BOND', startPrice: 105, drift: 0.03, vol: 0.1, marketBeta: -0.25, meanRevertSpeed: 1.8 },
    { symbol: 'GOLD', startPrice: 185, drift: 0.03, vol: 0.15, marketBeta: 0.1, meanRevertSpeed: 2.0 },
  ],
};

/**
 * Generates deterministic multi-asset synthetic price series for a given market regime.
 */
export function generateSyntheticMarket(
  regime: MarketRegime,
  days: number,
  seed: number
): AssetSeries[] {
  const rng = createRng(seed);
  const dates = generateTradingDates(days);
  const specs = REGIME_SPECS[regime];
  const dt = 1 / 252;
  const sqrtDt = Math.sqrt(dt);

  const closesByAsset: number[][] = specs.map((s) => [s.startPrice]);
  let volMultiplier = 1;

  for (let t = 1; t < days; t++) {
    const marketFactor = sampleNormal(rng);
    // Simple GARCH-like volatility clustering in high_vol regime
    if (regime === 'high_vol') {
      volMultiplier = 0.85 * volMultiplier + 0.15 * (0.7 + Math.abs(marketFactor));
    } else {
      volMultiplier = 1;
    }

    for (let a = 0; a < specs.length; a++) {
      const spec = specs[a];
      const prev = closesByAsset[a][t - 1];
      const idio = sampleNormal(rng);
      const beta = spec.marketBeta;
      const idioWeight = Math.sqrt(Math.max(0, 1 - beta * beta));
      const shock = beta * marketFactor + idioWeight * idio;

      let nextPrice: number;
      if (regime === 'mean_reverting') {
        const theta = spec.meanRevertSpeed ?? 2.0;
        const logPrev = Math.log(prev);
        const logMean = Math.log(spec.startPrice) + spec.drift * (t * dt);
        const dLog =
          theta * (logMean - logPrev) * dt + spec.vol * sqrtDt * shock;
        nextPrice = Math.exp(logPrev + dLog);
      } else {
        const effVol = spec.vol * volMultiplier;
        const dLog =
          (spec.drift - 0.5 * effVol * effVol) * dt + effVol * sqrtDt * shock;
        nextPrice = prev * Math.exp(dLog);
      }
      closesByAsset[a].push(Math.max(1, Number(nextPrice.toFixed(4))));
    }
  }

  return specs.map((spec, idx) => ({
    symbol: spec.symbol,
    dates,
    closes: closesByAsset[idx],
  }));
}

/**
 * Parses uploaded CSV text.
 * Supports:
 * 1) Standard OHLCV CSV: Date,Open,High,Low,Close,Volume -> single asset "CUSTOM"
 * 2) Multi-asset Close CSV: Date,SYM1,SYM2,... -> multiple assets
 */
export function parseOhlcvCsv(csvText: string, fileName = 'CUSTOM'): AssetSeries[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 10) {
    throw new Error('CSV must contain a header row and at least 10 data rows.');
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  const lower = headers.map((h) => h.toLowerCase());
  const dateIdx = lower.findIndex((h) => h === 'date' || h === 'timestamp' || h === 'time');
  const closeIdx = lower.findIndex((h) => h === 'close' || h === 'adj close' || h === 'price');

  if (dateIdx === -1) {
    throw new Error('CSV header must include a "Date" column.');
  }

  // Case 1: Standard OHLCV with a Close column
  if (closeIdx !== -1 && headers.length <= 7) {
    const dates: string[] = [];
    const closes: number[] = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const d = cols[dateIdx];
      const c = Number(cols[closeIdx]);
      if (d && Number.isFinite(c) && c > 0) {
        dates.push(d);
        closes.push(c);
      }
    }
    if (closes.length < 10) {
      throw new Error('CSV has fewer than 10 valid Close price rows.');
    }
    const cleanName =
      fileName.replace(/\.csv$/i, '').toUpperCase().slice(0, 12) || 'CUSTOM';
    return [{ symbol: cleanName, dates, closes }];
  }

  // Case 2: Multi-asset price table (Date, SYM1, SYM2, ...)
  const assetCols = headers
    .map((name, idx) => ({ name: name.toUpperCase(), idx }))
    .filter((c) => c.idx !== dateIdx);

  if (assetCols.length === 0) {
    throw new Error('No numeric price columns found in CSV.');
  }

  const dates: string[] = [];
  const seriesData: number[][] = assetCols.map(() => []);

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    const d = cols[dateIdx];
    const vals = assetCols.map((c) => Number(cols[c.idx]));
    if (d && vals.every((v) => Number.isFinite(v) && v > 0)) {
      dates.push(d);
      vals.forEach((v, idx) => seriesData[idx].push(v));
    }
  }

  if (dates.length < 10) {
    throw new Error('CSV has fewer than 10 valid multi-asset rows.');
  }

  return assetCols.map((c, idx) => ({
    symbol: c.name,
    dates,
    closes: seriesData[idx],
  }));
}

function sma(arr: number[], endIdx: number, window: number): number {
  const start = Math.max(0, endIdx - window + 1);
  let sum = 0;
  for (let i = start; i <= endIdx; i++) sum += arr[i];
  return sum / (endIdx - start + 1);
}

function computeCorrelationMatrix(assets: AssetSeries[]): CorrelationMatrix {
  const symbols = assets.map((a) => a.symbol);
  const n = assets.length;
  const returns: number[][] = assets.map((a) => {
    const r: number[] = [];
    for (let i = 1; i < a.closes.length; i++) {
      r.push((a.closes[i] - a.closes[i - 1]) / a.closes[i - 1]);
    }
    return r;
  });

  const means = returns.map((r) =>
    r.length ? r.reduce((acc, v) => acc + v, 0) / r.length : 0
  );

  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i; j < n; j++) {
      if (i === j) {
        matrix[i][j] = 1;
        continue;
      }
      const len = Math.min(returns[i].length, returns[j].length);
      let cov = 0;
      let varI = 0;
      let varJ = 0;
      for (let k = 0; k < len; k++) {
        const di = returns[i][k] - means[i];
        const dj = returns[j][k] - means[j];
        cov += di * dj;
        varI += di * di;
        varJ += dj * dj;
      }
      const denom = Math.sqrt(varI * varJ);
      const corr = denom > 1e-12 ? cov / denom : 0;
      matrix[i][j] = Number(corr.toFixed(3));
      matrix[j][i] = Number(corr.toFixed(3));
    }
  }

  return { symbols, matrix };
}

/**
 * Deterministic multi-asset portfolio backtester.
 */
export function runBacktest(
  config: BacktestConfig,
  customAssets?: AssetSeries[]
): BacktestResult {
  const assets =
    customAssets && customAssets.length > 0
      ? customAssets
      : generateSyntheticMarket(config.regime, config.days, config.seed);

  const numDays = Math.min(...assets.map((a) => a.dates.length));
  const dates = assets[0].dates.slice(0, numDays);
  const feeRate = config.feeBps / 10000;

  // Normalize target base allocations
  const rawWeights = assets.map((a) => Math.max(0, config.allocations[a.symbol] ?? 1));
  const weightSum = rawWeights.reduce((acc, w) => acc + w, 0);
  const baseWeights =
    weightSum > 0
      ? rawWeights.map((w) => w / weightSum)
      : assets.map(() => 1 / assets.length);

  // Portfolio state
  let cash = config.initialCapital;
  const shares = new Array<number>(assets.length).fill(0);
  const trades: TradeRecord[] = [];
  let tradeId = 1;
  let totalFees = 0;

  // Benchmark state (Equal-Weight Buy & Hold)
  const benchShares = assets.map(
    (a) => (config.initialCapital / assets.length) / a.closes[0]
  );

  const equityCurve: EquityPoint[] = [];
  let peakEquity = config.initialCapital;
  let prevEquity = config.initialCapital;
  let currentDdDays = 0;
  let maxDrawdown = 0;
  let maxDrawdownDays = 0;

  const portfolioDailyReturns: number[] = [];

  for (let t = 0; t < numDays; t++) {
    const prices = assets.map((a) => a.closes[t]);
    const portfolioVal =
      cash + shares.reduce((acc, sh, i) => acc + sh * prices[i], 0);

    // Determine target weights for day t
    let targetWeights: number[] | null = null;
    let reason = '';

    if (config.strategy === 'equal_weight') {
      if (t === 0) {
        targetWeights = baseWeights;
        reason = 'Initial Allocation';
      } else if (config.rebalancePeriod > 0 && t % config.rebalancePeriod === 0) {
        targetWeights = baseWeights;
        reason = 'Periodic Rebalance';
      }
    } else if (config.strategy === 'sma_crossover') {
      if (t === 0 || t % Math.max(1, Math.min(5, config.rebalancePeriod || 1)) === 0) {
        targetWeights = assets.map((a, idx) => {
          if (t < config.slowSma) return 0;
          const fast = sma(a.closes, t, config.fastSma);
          const slow = sma(a.closes, t, config.slowSma);
          return fast > slow ? baseWeights[idx] : 0;
        });
        reason = `SMA(${config.fastSma}/${config.slowSma}) Signal`;
      }
    } else if (config.strategy === 'momentum') {
      if (t === 0 || t % Math.max(1, config.rebalancePeriod) === 0) {
        const lb = config.momentumLookback;
        if (t < lb) {
          targetWeights = baseWeights;
          reason = 'Warmup Equal Weight';
        } else {
          const scores = assets.map((a) => (a.closes[t] - a.closes[t - lb]) / a.closes[t - lb]);
          const positive = scores.map((s, idx) => ({ s, idx })).filter((x) => x.s > 0);
          positive.sort((a, b) => b.s - a.s);
          const topK = positive.slice(0, Math.max(1, Math.ceil(assets.length / 2)));
          targetWeights = new Array(assets.length).fill(0);
          if (topK.length > 0) {
            const w = 1 / topK.length;
            topK.forEach((item) => {
              targetWeights![item.idx] = w;
            });
          }
          reason = `Momentum(${lb}d) Top-${topK.length}`;
        }
      }
    } else if (config.strategy === 'vol_targeting') {
      if (t === 0 || t % Math.max(1, config.rebalancePeriod) === 0) {
        if (portfolioDailyReturns.length < 20) {
          targetWeights = baseWeights;
          reason = 'Vol Target Warmup';
        } else {
          const recent = portfolioDailyReturns.slice(-20);
          const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
          const variance =
            recent.reduce((a, b) => a + (b - mean) ** 2, 0) / (recent.length - 1);
          const annVol = Math.sqrt(variance * 252);
          const scalar = annVol > 1e-6 ? Math.min(1.0, config.targetVol / annVol) : 1.0;
          targetWeights = baseWeights.map((w) => w * scalar);
          reason = `Vol Target (${(annVol * 100).toFixed(1)}% -> ${(scalar * 100).toFixed(0)}%)`;
        }
      }
    }

    // Execute rebalance if targetWeights was produced
    if (targetWeights) {
      // Sell overweight positions first, then buy underweight
      const desiredDollar = targetWeights.map((w) => w * portfolioVal);
      const currentDollar = shares.map((sh, i) => sh * prices[i]);

      // Pass 1: Sells
      for (let i = 0; i < assets.length; i++) {
        const diffDollar = desiredDollar[i] - currentDollar[i];
        if (diffDollar < -Math.max(25, portfolioVal * 0.005)) {
          const sellShares = Math.min(shares[i], Math.abs(diffDollar) / prices[i]);
          if (sellShares > 1e-6) {
            const notional = sellShares * prices[i];
            const fee = notional * feeRate;
            shares[i] -= sellShares;
            cash += notional - fee;
            totalFees += fee;
            trades.push({
              id: tradeId++,
              date: dates[t],
              symbol: assets[i].symbol,
              side: 'SELL',
              shares: Number(sellShares.toFixed(4)),
              price: Number(prices[i].toFixed(2)),
              notional: Number(notional.toFixed(2)),
              fee: Number(fee.toFixed(2)),
              reason,
            });
          }
        }
      }

      // Pass 2: Buys
      for (let i = 0; i < assets.length; i++) {
        const diffDollar = desiredDollar[i] - shares[i] * prices[i];
        if (diffDollar > Math.max(25, portfolioVal * 0.005)) {
          const maxAffordable = cash / (1 + feeRate);
          const buyNotional = Math.min(diffDollar, maxAffordable);
          if (buyNotional > 10) {
            const buyShares = buyNotional / prices[i];
            const fee = buyNotional * feeRate;
            shares[i] += buyShares;
            cash -= buyNotional + fee;
            totalFees += fee;
            trades.push({
              id: tradeId++,
              date: dates[t],
              symbol: assets[i].symbol,
              side: 'BUY',
              shares: Number(buyShares.toFixed(4)),
              price: Number(prices[i].toFixed(2)),
              notional: Number(buyNotional.toFixed(2)),
              fee: Number(fee.toFixed(2)),
              reason,
            });
          }
        }
      }
    }

    const endEquity =
      cash + shares.reduce((acc, sh, i) => acc + sh * prices[i], 0);
    const benchmarkVal = benchShares.reduce(
      (acc, sh, i) => acc + sh * prices[i],
      0
    );

    if (endEquity > peakEquity) {
      peakEquity = endEquity;
      currentDdDays = 0;
    } else {
      currentDdDays += 1;
      if (currentDdDays > maxDrawdownDays) maxDrawdownDays = currentDdDays;
    }

    const drawdown = peakEquity > 0 ? (endEquity - peakEquity) / peakEquity : 0;
    if (drawdown < maxDrawdown) maxDrawdown = drawdown;

    const dailyReturn = t === 0 ? 0 : (endEquity - prevEquity) / prevEquity;
    if (t > 0) portfolioDailyReturns.push(dailyReturn);
    prevEquity = endEquity;

    equityCurve.push({
      date: dates[t],
      equity: Number(endEquity.toFixed(2)),
      benchmark: Number(benchmarkVal.toFixed(2)),
      drawdown: Number(drawdown.toFixed(6)),
      dailyReturn: Number(dailyReturn.toFixed(6)),
    });
  }

  // Risk & Performance Metrics
  const finalEquity = equityCurve[equityCurve.length - 1]?.equity ?? config.initialCapital;
  const totalReturn = (finalEquity - config.initialCapital) / config.initialCapital;
  const years = Math.max(1 / 252, (numDays - 1) / 252);
  const cagr = Math.pow(Math.max(1e-6, finalEquity / config.initialCapital), 1 / years) - 1;

  const nRet = portfolioDailyReturns.length;
  const meanDaily =
    nRet > 0 ? portfolioDailyReturns.reduce((a, b) => a + b, 0) / nRet : 0;
  const varianceDaily =
    nRet > 1
      ? portfolioDailyReturns.reduce((a, b) => a + (b - meanDaily) ** 2, 0) / (nRet - 1)
      : 0;
  const stdDaily = Math.sqrt(varianceDaily);
  const annualizedVol = stdDaily * Math.sqrt(252);

  const dailyRf = config.riskFreeRate / 252;
  const excessMean = meanDaily - dailyRf;
  const sharpeRatio =
    stdDaily > 1e-9 ? (excessMean * Math.sqrt(252)) / stdDaily : 0;

  const downsideSq =
    nRet > 1
      ? portfolioDailyReturns.reduce((acc, r) => {
          const diff = Math.min(0, r - dailyRf);
          return acc + diff * diff;
        }, 0) /
        (nRet - 1)
      : 0;
  const downsideDev = Math.sqrt(downsideSq);
  const sortinoRatio =
    downsideDev > 1e-9 ? (excessMean * Math.sqrt(252)) / downsideDev : 0;

  // Historical VaR (95% and 99%) as positive daily loss fraction
  const sortedReturns = [...portfolioDailyReturns].sort((a, b) => a - b);
  const idx95 = Math.max(0, Math.floor(0.05 * sortedReturns.length));
  const idx99 = Math.max(0, Math.floor(0.01 * sortedReturns.length));
  const var95 = sortedReturns.length > 0 ? Math.max(0, -sortedReturns[idx95]) : 0;
  const var99 = sortedReturns.length > 0 ? Math.max(0, -sortedReturns[idx99]) : 0;

  const calmarRatio =
    Math.abs(maxDrawdown) > 1e-6 ? cagr / Math.abs(maxDrawdown) : 0;
  const winningDays = portfolioDailyReturns.filter((r) => r > 0).length;
  const winRate = nRet > 0 ? winningDays / nRet : 0;

  const correlation = computeCorrelationMatrix(assets);

  return {
    config,
    assets,
    equityCurve,
    trades,
    metrics: {
      totalReturn,
      cagr,
      annualizedVol,
      sharpeRatio,
      sortinoRatio,
      maxDrawdown,
      maxDrawdownDays,
      var95,
      var99,
      calmarRatio,
      winRate,
      totalTrades: trades.length,
      totalFees,
    },
    correlation,
  };
}
