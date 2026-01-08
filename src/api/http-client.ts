import axios, { type AxiosInstance, type AxiosRequestConfig, type AxiosError } from 'axios';
import { TokenBucket } from './rate-limiter.js';
import { getLogger } from '../utils/logger.js';
import { ApiError, NetworkError, RateLimitError, TimeoutError } from '../utils/errors.js';

export interface RetryConfig {
  maxRetries: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export interface HttpClientConfig {
  baseURL: string;
  rateLimiter?: TokenBucket;
  retry?: Partial<RetryConfig>;
  timeout?: number;
}

const DEFAULT_RETRY_CONFIG: RetryConfig = {
  maxRetries: 5,
  baseDelayMs: 1000,
  maxDelayMs: 32000,
};

export class HttpClient {
  private client: AxiosInstance;
  private rateLimiter?: TokenBucket;
  private retryConfig: RetryConfig;
  private logger = getLogger();
  private requestCount = 0;

  constructor(config: HttpClientConfig) {
    this.client = axios.create({
      baseURL: config.baseURL,
      timeout: config.timeout ?? 30000,
    });

    this.rateLimiter = config.rateLimiter;
    this.retryConfig = { ...DEFAULT_RETRY_CONFIG, ...config.retry };
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return this.requestWithRetry<T>('GET', url, config);
  }

  getRequestCount(): number {
    return this.requestCount;
  }

  resetRequestCount(): void {
    this.requestCount = 0;
  }

  private async requestWithRetry<T>(
    method: string,
    url: string,
    config?: AxiosRequestConfig,
    attempt: number = 0
  ): Promise<T> {
    try {
      if (this.rateLimiter) {
        await this.rateLimiter.acquire(1);
      }

      this.requestCount++;
      this.logger.debug(
        { method, url, attempt, requestCount: this.requestCount },
        'Making HTTP request'
      );

      const response = await this.client.request<T>({
        method,
        url,
        ...config,
      });

      return response.data;
    } catch (error) {
      return this.handleError<T>(error, method, url, config, attempt);
    }
  }

  private async handleError<T>(
    error: unknown,
    method: string,
    url: string,
    config?: AxiosRequestConfig,
    attempt: number = 0
  ): Promise<T> {
    const axiosError = error as AxiosError;

    if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
      throw new TimeoutError(`Request timeout: ${url}`, this.client.defaults.timeout ?? 30000);
    }

    if (!axiosError.response) {
      throw new NetworkError(`Network error: ${axiosError.message}`);
    }

    const statusCode = axiosError.response.status;
    const isRateLimitError = statusCode === 429;
    const isServerError = statusCode >= 500;
    const isRetryable = isRateLimitError || isServerError;

    if (!isRetryable || attempt >= this.retryConfig.maxRetries) {
      if (isRateLimitError) {
        throw new RateLimitError('Rate limit exceeded', this.calculateBackoff(attempt, true));
      }
      throw new ApiError(
        `API request failed: ${axiosError.message}`,
        statusCode,
        axiosError.response.data
      );
    }

    const delayMs = this.calculateBackoff(attempt, isRateLimitError);
    this.logger.warn(
      { statusCode, attempt, delayMs, url },
      'Retrying request after error'
    );

    await this.delay(delayMs);
    return this.requestWithRetry<T>(method, url, config, attempt + 1);
  }

  private calculateBackoff(attempt: number, isRateLimit: boolean): number {
    const baseBackoff = this.retryConfig.baseDelayMs * Math.pow(2, attempt);
    const jitter = Math.random() * 0.5 + 0.5;
    let delay = baseBackoff * jitter;

    if (isRateLimit) {
      delay = delay * 2;
    }

    return Math.min(delay, this.retryConfig.maxDelayMs);
  }

  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
