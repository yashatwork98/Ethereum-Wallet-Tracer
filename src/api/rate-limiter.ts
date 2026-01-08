import { getLogger } from '../utils/logger.js';

export class TokenBucket {
  private tokens: number;
  private lastRefill: number;
  private readonly capacity: number;
  private readonly refillRate: number;
  private readonly logger = getLogger();

  constructor(capacity: number, refillRatePerSecond: number) {
    this.capacity = capacity;
    this.refillRate = refillRatePerSecond;
    this.tokens = capacity;
    this.lastRefill = Date.now();
  }

  async acquire(tokensNeeded: number = 1): Promise<void> {
    while (!this.tryConsume(tokensNeeded)) {
      const waitTime = this.getWaitTime(tokensNeeded);
      this.logger.debug({ waitTime, tokensNeeded }, 'Rate limiter waiting for tokens');
      await this.delay(waitTime);
    }
  }

  tryConsume(tokensNeeded: number): boolean {
    this.refill();

    if (this.tokens >= tokensNeeded) {
      this.tokens -= tokensNeeded;
      return true;
    }

    return false;
  }

  getAvailableTokens(): number {
    this.refill();
    return Math.floor(this.tokens);
  }

  getWaitTime(tokensNeeded: number): number {
    this.refill();
    if (this.tokens >= tokensNeeded) {
      return 0;
    }
    const tokensRequired = tokensNeeded - this.tokens;
    return Math.ceil((tokensRequired / this.refillRate) * 1000);
  }

  private refill(): void {
    const now = Date.now();
    const timePassed = (now - this.lastRefill) / 1000;
    const tokensToAdd = timePassed * this.refillRate;

    this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd);
    this.lastRefill = now;
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export class RateLimiterManager {
  private limiters: Map<string, TokenBucket> = new Map();

  getOrCreate(name: string, capacity: number, refillRate: number): TokenBucket {
    let limiter = this.limiters.get(name);
    if (!limiter) {
      limiter = new TokenBucket(capacity, refillRate);
      this.limiters.set(name, limiter);
    }
    return limiter;
  }

  get(name: string): TokenBucket | undefined {
    return this.limiters.get(name);
  }
}

export const rateLimiterManager = new RateLimiterManager();
