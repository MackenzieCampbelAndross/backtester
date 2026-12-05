import {
  runBacktest,
  type AssetSeries,
  type BacktestConfig,
  type BacktestResult,
} from './backtester';

export interface WorkerRequest {
  requestId: number;
  config: BacktestConfig;
  customAssets?: AssetSeries[];
}

export interface WorkerResponse {
  requestId: number;
  result?: BacktestResult;
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const { requestId, config, customAssets } = event.data;
  try {
    const result = runBacktest(config, customAssets);
    const response: WorkerResponse = { requestId, result };
    self.postMessage(response);
  } catch (err) {
    const response: WorkerResponse = {
      requestId,
      error: err instanceof Error ? err.message : 'Backtest execution failed.',
    };
    self.postMessage(response);
  }
};
