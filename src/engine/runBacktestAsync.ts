import {
  runBacktest,
  type AssetSeries,
  type BacktestConfig,
  type BacktestResult,
} from './backtester';
import type { WorkerRequest, WorkerResponse } from './backtest.worker';

let workerInstance: Worker | null = null;
let nextRequestId = 1;

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    workerInstance = new Worker(
      new URL('./backtest.worker.ts', import.meta.url),
      { type: 'module' }
    );
  }
  return workerInstance;
}

export function runBacktestAsync(
  config: BacktestConfig,
  customAssets?: AssetSeries[]
): Promise<BacktestResult> {
  const worker = getWorker();
  if (!worker) {
    return new Promise((resolve) => {
      setTimeout(() => resolve(runBacktest(config, customAssets)), 0);
    });
  }

  return new Promise((resolve, reject) => {
    const requestId = nextRequestId++;

    const handleMessage = (event: MessageEvent<WorkerResponse>) => {
      if (event.data.requestId !== requestId) return;
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      if (event.data.error) {
        reject(new Error(event.data.error));
      } else if (event.data.result) {
        resolve(event.data.result);
      }
    };

    const handleError = (err: ErrorEvent) => {
      worker.removeEventListener('message', handleMessage);
      worker.removeEventListener('error', handleError);
      reject(new Error(err.message || 'Worker error'));
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);

    const payload: WorkerRequest = { requestId, config, customAssets };
    worker.postMessage(payload);
  });
}
