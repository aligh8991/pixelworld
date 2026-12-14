import type { ToWorker, FromWorker } from '../shared/protocol';

export class SimClient {
  private worker: Worker;

  constructor(onMessage: (m: FromWorker) => void) {
    this.worker = new Worker(new URL('../sim/worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (e: MessageEvent) => onMessage(e.data as FromWorker);
  }

  post(m: ToWorker): void {
    this.worker.postMessage(m);
  }

  destroy(): void {
    this.worker.terminate();
  }
}
