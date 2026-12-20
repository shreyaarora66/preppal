// In-memory background queue: bounded size, limited concurrency, retries with backoff.
// Jobs are lost if the process is killed; a normal shutdown waits for them (see drain).
class JobQueue {
  constructor({ concurrency = 5, maxSize = 1000, maxAttempts = 3, retryDelayMs = 1000 } = {}) {
    this.concurrency = concurrency;
    this.maxSize = maxSize;
    this.maxAttempts = maxAttempts;
    this.retryDelayMs = retryDelayMs;
    this.waiting = [];
    this.running = 0;
    this.idleCallbacks = [];
  }

  // Number of unfinished jobs
  get size() {
    return this.waiting.length + this.running;
  }

  // Returns false when the queue is full. A job is an async function;
  // an error with `retryable: false` is not retried.
  add(job) {
    if (this.size >= this.maxSize) return false;
    this.waiting.push(job);
    this.#startNext();
    return true;
  }

  // Resolves true once every job is finished, or false after `timeoutMs`
  drain(timeoutMs) {
    if (this.size === 0) return Promise.resolve(true);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), timeoutMs);
      this.idleCallbacks.push(() => {
        clearTimeout(timer);
        resolve(true);
      });
    });
  }

  #startNext() {
    while (this.running < this.concurrency && this.waiting.length > 0) {
      const job = this.waiting.shift();
      this.running++;
      this.#run(job).finally(() => {
        this.running--;
        this.#startNext();
        if (this.size === 0) this.idleCallbacks.splice(0).forEach((done) => done());
      });
    }
  }

  async #run(job) {
    for (let attempt = 1; attempt <= this.maxAttempts; attempt++) {
      try {
        return await job();
      } catch (error) {
        if (error.retryable === false || attempt === this.maxAttempts) {
          console.error(`Background job failed after ${attempt} attempt(s):`, error.message);
          return;
        }
        const delay = this.retryDelayMs * 2 ** (attempt - 1);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }
}

module.exports = JobQueue;
