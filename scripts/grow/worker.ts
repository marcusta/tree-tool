// One of pool.ts's workers: grows the trees it is sent, one at a time.
import { growJob, type Job } from './pool';

declare const self: Worker;
self.onmessage = (e: MessageEvent<Job>) => {
    try { self.postMessage({ done: growJob(e.data) }); } catch (error) { self.postMessage({ error: (error as Error).message }); }
};
