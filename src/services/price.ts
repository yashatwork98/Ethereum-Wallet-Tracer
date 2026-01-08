import { EtherscanClient } from '../api/etherscan.js';
import { CoinGeckoClient } from '../api/coingecko.js';
import { getLogger } from '../utils/logger.js';
import { priceCache } from './cache.js';

export class PriceService {
  private etherscan: EtherscanClient;
  private coingecko: CoinGeckoClient;
  private logger = getLogger();

  constructor(etherscan: EtherscanClient, coingeckoApiKey?: string) {
    this.etherscan = etherscan;
    this.coingecko = new CoinGeckoClient(coingeckoApiKey);
  }

  async getEthPrice(): Promise<number> {
    const cached = priceCache.get('eth_price');
    if (cached !== undefined) {
      return cached;
    }

    try {
      const price = await this.etherscan.getEthPrice();
      if (price > 0) {
        priceCache.set('eth_price', price, 60000);
        return price;
      }
    } catch (error) {
      this.logger.warn({ error }, 'Failed to get ETH price from Etherscan, trying CoinGecko');
    }

    try {
      const price = await this.coingecko.getEthPrice();
      if (price > 0) {
        priceCache.set('eth_price', price, 60000);
        return price;
      }
    } catch (error) {
      this.logger.warn({ error }, 'Failed to get ETH price from CoinGecko');
    }

    this.logger.error('Could not fetch ETH price from any source');
    return 0;
  }

  async getTokenPrice(contractAddress: string): Promise<number> {
    const normalizedAddress = contractAddress.toLowerCase();
    const cached = priceCache.get(`token_price_${normalizedAddress}`);
    if (cached !== undefined) {
      return cached;
    }

    try {
      const price = await this.coingecko.getTokenPrice(normalizedAddress);
      if (price !== null && price > 0) {
        priceCache.set(`token_price_${normalizedAddress}`, price, 300000);
        return price;
      }
    } catch (error) {
      this.logger.debug({ contractAddress, error }, 'Failed to get token price');
    }

    return 0;
  }

  async getTokenPrices(contractAddresses: string[]): Promise<Map<string, number>> {
    if (contractAddresses.length === 0) {
      return new Map();
    }

    return this.coingecko.getTokenPrices(contractAddresses);
  }

  async prefetchTokenPrices(contractAddresses: string[]): Promise<void> {
    const uniqueAddresses = [...new Set(contractAddresses.map((a) => a.toLowerCase()))];
    const uncached = uniqueAddresses.filter((a) => !priceCache.has(`token_price_${a}`));

    if (uncached.length === 0) {
      return;
    }

    this.logger.debug({ count: uncached.length }, 'Prefetching token prices');

    try {
      const prices = await this.coingecko.getTokenPrices(uncached);
      for (const [address, price] of prices) {
        priceCache.set(`token_price_${address}`, price, 300000);
      }
      this.logger.debug({ fetched: prices.size, requested: uncached.length }, 'Token prices prefetched');
    } catch (error) {
      this.logger.warn({ error }, 'Failed to prefetch token prices');
    }
  }
}
