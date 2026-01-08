import { HttpClient } from './http-client.js';
import { TokenBucket } from './rate-limiter.js';
import { getLogger } from '../utils/logger.js';
import { priceCache } from '../services/cache.js';
import { CoinGeckoPriceSchema } from '../types/api.js';

const COINGECKO_BASE_URL = 'https://api.coingecko.com/api/v3';
const COINGECKO_PRO_URL = 'https://pro-api.coingecko.com/api/v3';
const TOKEN_BATCH_SIZE = 100;
const PRICE_CACHE_TTL = 300000;

export class CoinGeckoClient {
  private client: HttpClient;
  private apiKey?: string;
  private isDemoKey: boolean;
  private logger = getLogger();

  constructor(apiKey?: string) {
    this.apiKey = apiKey;
    // Demo keys start with "CG-", Pro keys don't
    this.isDemoKey = apiKey?.startsWith('CG-') ?? false;

    // Demo keys use regular API, Pro keys use Pro API
    const useProApi = apiKey && !this.isDemoKey;
    const rateLimit = apiKey ? 30 : 5;
    const rateLimiter = new TokenBucket(rateLimit, rateLimit / 60);

    this.client = new HttpClient({
      baseURL: useProApi ? COINGECKO_PRO_URL : COINGECKO_BASE_URL,
      rateLimiter,
      timeout: 30000,
    });
  }

  private addApiKeyParam(params: URLSearchParams): void {
    if (this.apiKey) {
      // Demo keys use x_cg_demo_api_key, Pro keys use x_cg_pro_api_key
      const paramName = this.isDemoKey ? 'x_cg_demo_api_key' : 'x_cg_pro_api_key';
      params.set(paramName, this.apiKey);
    }
  }

  async getEthPrice(): Promise<number> {
    const cached = priceCache.get('coingecko_eth_usd');
    if (cached !== undefined) {
      return cached;
    }

    try {
      const params = new URLSearchParams({
        ids: 'ethereum',
        vs_currencies: 'usd',
      });

      this.addApiKeyParam(params);

      const response = await this.client.get<unknown>(`/simple/price?${params.toString()}`);
      const parsed = CoinGeckoPriceSchema.safeParse(response);

      if (!parsed.success || !parsed.data.ethereum?.usd) {
        this.logger.warn({ response }, 'Invalid CoinGecko ETH price response');
        return 0;
      }

      const price = parsed.data.ethereum.usd;
      priceCache.set('coingecko_eth_usd', price, 60000);

      this.logger.debug({ price }, 'Fetched ETH price from CoinGecko');
      return price;
    } catch (error) {
      this.logger.warn({ error }, 'Failed to fetch ETH price from CoinGecko');
      return 0;
    }
  }

  async getTokenPrices(contractAddresses: string[]): Promise<Map<string, number>> {
    const prices = new Map<string, number>();

    if (contractAddresses.length === 0) {
      return prices;
    }

    const uncachedAddresses: string[] = [];
    for (const address of contractAddresses) {
      const normalizedAddress = address.toLowerCase();
      const cached = priceCache.get(`token_${normalizedAddress}`);
      if (cached !== undefined) {
        prices.set(normalizedAddress, cached);
      } else {
        uncachedAddresses.push(normalizedAddress);
      }
    }

    if (uncachedAddresses.length === 0) {
      return prices;
    }

    const batches = this.chunkArray(uncachedAddresses, TOKEN_BATCH_SIZE);

    for (const batch of batches) {
      try {
        const batchPrices = await this.fetchTokenBatchPrices(batch);
        for (const [address, price] of batchPrices) {
          prices.set(address, price);
          priceCache.set(`token_${address}`, price, PRICE_CACHE_TTL);
        }
      } catch (error) {
        this.logger.warn({ error, batchSize: batch.length }, 'Failed to fetch token batch prices');
      }
    }

    return prices;
  }

  async getTokenPrice(contractAddress: string): Promise<number | null> {
    const prices = await this.getTokenPrices([contractAddress]);
    return prices.get(contractAddress.toLowerCase()) ?? null;
  }

  private async fetchTokenBatchPrices(addresses: string[]): Promise<Map<string, number>> {
    const prices = new Map<string, number>();

    const params = new URLSearchParams({
      contract_addresses: addresses.join(','),
      vs_currencies: 'usd',
    });

    this.addApiKeyParam(params);

    try {
      const response = await this.client.get<unknown>(
        `/simple/token_price/ethereum?${params.toString()}`
      );

      const parsed = CoinGeckoPriceSchema.safeParse(response);
      if (!parsed.success) {
        this.logger.debug({ response }, 'Invalid CoinGecko token price response');
        return prices;
      }

      for (const [address, data] of Object.entries(parsed.data)) {
        if (data.usd !== undefined && data.usd > 0) {
          prices.set(address.toLowerCase(), data.usd);
        }
      }

      this.logger.debug(
        { requested: addresses.length, received: prices.size },
        'Fetched token prices from CoinGecko'
      );
    } catch (error) {
      this.logger.warn({ error, addressCount: addresses.length }, 'Failed to fetch token prices');
    }

    return prices;
  }

  private chunkArray<T>(array: T[], size: number): T[][] {
    const chunks: T[][] = [];
    for (let i = 0; i < array.length; i += size) {
      chunks.push(array.slice(i, i + size));
    }
    return chunks;
  }
}
