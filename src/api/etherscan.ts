import { HttpClient } from './http-client.js';
import { TokenBucket } from './rate-limiter.js';
import { getLogger } from '../utils/logger.js';
import { priceCache, contractCache } from '../services/cache.js';
import {
  EthTransactionSchema,
  ERC20TransferSchema,
  EtherscanBaseResponseSchema,
  EthPriceResultSchema,
  type EthTransaction,
  type ERC20Transfer,
  type PaginationOptions,
} from '../types/api.js';
import { ApiError } from '../utils/errors.js';

const ETHERSCAN_BASE_URL = 'https://api.etherscan.io/v2/api';
const CHAIN_ID = '1'; // Ethereum Mainnet
const PAGE_SIZE = 1000;
const MAX_RESULTS = 10000;

export class EtherscanClient {
  private client: HttpClient;
  private apiKey: string;
  private chainId: string;
  private logger = getLogger();

  constructor(apiKey: string, rateLimitRps: number = 2, chainId: string = CHAIN_ID) {
    this.apiKey = apiKey;
    this.chainId = chainId;
    // Use capacity of 1 to ensure strict rate limiting
    const rateLimiter = new TokenBucket(1, rateLimitRps);

    this.client = new HttpClient({
      baseURL: ETHERSCAN_BASE_URL,
      rateLimiter,
      timeout: 30000,
    });
  }

  async getEthTransactions(
    address: string,
    options: PaginationOptions = {},
    retryCount: number = 0
  ): Promise<EthTransaction[]> {
    const { page = 1, offset = PAGE_SIZE, startBlock = 0, endBlock = 99999999, sort = 'desc' } = options;

    const params = new URLSearchParams({
      chainid: this.chainId,
      module: 'account',
      action: 'txlist',
      address,
      startblock: startBlock.toString(),
      endblock: endBlock.toString(),
      page: page.toString(),
      offset: offset.toString(),
      sort,
      apikey: this.apiKey,
    });

    this.logger.debug({ address, page, startBlock, endBlock }, 'Fetching ETH transactions');

    try {
      const response = await this.client.get<unknown>(`?${params.toString()}`);
      return this.parseTransactionResponse(response, 'txlist');
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 429 && retryCount < 3) {
        const delay = 1000 * (retryCount + 1);
        this.logger.warn({ retryCount, delay }, 'Rate limited, waiting before retry');
        await new Promise((r) => setTimeout(r, delay));
        return this.getEthTransactions(address, options, retryCount + 1);
      }
      throw error;
    }
  }

  async getAllEthTransactions(
    address: string,
    startBlock: number = 0,
    endBlock: number = 99999999
  ): Promise<EthTransaction[]> {
    const allTransactions: EthTransaction[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const transactions = await this.getEthTransactions(address, {
        page,
        offset: PAGE_SIZE,
        startBlock,
        endBlock,
        sort: 'desc',
      });

      allTransactions.push(...transactions);

      if (transactions.length < PAGE_SIZE) {
        hasMore = false;
      } else if (allTransactions.length >= MAX_RESULTS) {
        this.logger.warn(
          { address, count: allTransactions.length },
          'Hit 10k transaction limit for address'
        );
        hasMore = false;
      } else {
        page++;
      }
    }

    this.logger.info({ address, count: allTransactions.length }, 'Fetched all ETH transactions');
    return allTransactions;
  }

  async getErc20Transfers(
    address: string,
    options: PaginationOptions = {},
    retryCount: number = 0
  ): Promise<ERC20Transfer[]> {
    const { page = 1, offset = PAGE_SIZE, startBlock = 0, endBlock = 99999999, sort = 'desc' } = options;

    const params = new URLSearchParams({
      chainid: this.chainId,
      module: 'account',
      action: 'tokentx',
      address,
      startblock: startBlock.toString(),
      endblock: endBlock.toString(),
      page: page.toString(),
      offset: offset.toString(),
      sort,
      apikey: this.apiKey,
    });

    this.logger.debug({ address, page, startBlock, endBlock }, 'Fetching ERC-20 transfers');

    try {
      const response = await this.client.get<unknown>(`?${params.toString()}`);
      return this.parseErc20Response(response);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 429 && retryCount < 3) {
        const delay = 1000 * (retryCount + 1);
        this.logger.warn({ retryCount, delay }, 'Rate limited, waiting before retry');
        await new Promise((r) => setTimeout(r, delay));
        return this.getErc20Transfers(address, options, retryCount + 1);
      }
      throw error;
    }
  }

  async getAllErc20Transfers(
    address: string,
    startBlock: number = 0,
    endBlock: number = 99999999
  ): Promise<ERC20Transfer[]> {
    const allTransfers: ERC20Transfer[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const transfers = await this.getErc20Transfers(address, {
        page,
        offset: PAGE_SIZE,
        startBlock,
        endBlock,
        sort: 'desc',
      });

      allTransfers.push(...transfers);

      if (transfers.length < PAGE_SIZE) {
        hasMore = false;
      } else if (allTransfers.length >= MAX_RESULTS) {
        this.logger.warn(
          { address, count: allTransfers.length },
          'Hit 10k transfer limit for address'
        );
        hasMore = false;
      } else {
        page++;
      }
    }

    this.logger.info({ address, count: allTransfers.length }, 'Fetched all ERC-20 transfers');
    return allTransfers;
  }

  async getEthPrice(): Promise<number> {
    const cached = priceCache.get('eth_usd');
    if (cached !== undefined) {
      return cached;
    }

    const params = new URLSearchParams({
      chainid: this.chainId,
      module: 'stats',
      action: 'ethprice',
      apikey: this.apiKey,
    });

    const response = await this.client.get<unknown>(`?${params.toString()}`);
    const baseResponse = EtherscanBaseResponseSchema.safeParse(response);

    if (!baseResponse.success || baseResponse.data.status !== '1') {
      throw new ApiError('Failed to fetch ETH price', 500, response);
    }

    const priceResult = EthPriceResultSchema.safeParse(baseResponse.data.result);
    if (!priceResult.success) {
      throw new ApiError('Invalid ETH price response', 500, response);
    }

    const price = parseFloat(priceResult.data.ethusd);
    priceCache.set('eth_usd', price, 60000);

    this.logger.debug({ price }, 'Fetched ETH price');
    return price;
  }

  async isContract(address: string): Promise<boolean> {
    const normalizedAddress = address.toLowerCase();
    const cached = contractCache.get(normalizedAddress);
    if (cached !== undefined) {
      return cached;
    }

    const params = new URLSearchParams({
      chainid: this.chainId,
      module: 'proxy',
      action: 'eth_getCode',
      address: normalizedAddress,
      apikey: this.apiKey,
    });

    try {
      const response = await this.client.get<{ result: string }>(`?${params.toString()}`);
      const isContract = response.result !== '0x' && response.result.length > 2;

      contractCache.set(normalizedAddress, isContract);
      this.logger.debug({ address: normalizedAddress, isContract }, 'Checked contract status');

      return isContract;
    } catch (error) {
      this.logger.warn({ address, error }, 'Failed to check contract status');
      return false;
    }
  }

  async getBlockNumberByTimestamp(timestamp: number, closest: 'before' | 'after' = 'before'): Promise<number> {
    const params = new URLSearchParams({
      chainid: this.chainId,
      module: 'block',
      action: 'getblocknobytime',
      timestamp: timestamp.toString(),
      closest,
      apikey: this.apiKey,
    });

    const response = await this.client.get<unknown>(`?${params.toString()}`);
    const baseResponse = EtherscanBaseResponseSchema.safeParse(response);

    if (!baseResponse.success || baseResponse.data.status !== '1') {
      throw new ApiError('Failed to get block number by timestamp', 500, response);
    }

    return parseInt(baseResponse.data.result as string, 10);
  }

  getRequestCount(): number {
    return this.client.getRequestCount();
  }

  private parseTransactionResponse(response: unknown, action: string): EthTransaction[] {
    const baseResponse = EtherscanBaseResponseSchema.safeParse(response);

    if (!baseResponse.success) {
      this.logger.error({ response }, 'Invalid Etherscan response structure');
      throw new ApiError('Invalid Etherscan response', 500, response);
    }

    if (baseResponse.data.status === '0') {
      const result = baseResponse.data.result as string;
      if (baseResponse.data.message === 'No transactions found' || result === 'No transactions found') {
        return [];
      }
      // Check for rate limit error - throw to trigger retry
      if (result?.includes?.('rate limit') || result?.includes?.('Max calls')) {
        throw new ApiError('Rate limit reached', 429, baseResponse.data);
      }
      this.logger.warn({ message: baseResponse.data.message, result }, 'Etherscan returned error');
      return [];
    }

    if (!Array.isArray(baseResponse.data.result)) {
      return [];
    }

    const transactions: EthTransaction[] = [];
    for (const tx of baseResponse.data.result) {
      const parsed = EthTransactionSchema.safeParse(tx);
      if (parsed.success) {
        transactions.push(parsed.data);
      } else {
        this.logger.debug({ tx, errors: parsed.error.errors }, 'Skipping invalid transaction');
      }
    }

    return transactions;
  }

  private parseErc20Response(response: unknown): ERC20Transfer[] {
    const baseResponse = EtherscanBaseResponseSchema.safeParse(response);

    if (!baseResponse.success) {
      this.logger.error({ response }, 'Invalid Etherscan response structure');
      throw new ApiError('Invalid Etherscan response', 500, response);
    }

    if (baseResponse.data.status === '0') {
      const result = baseResponse.data.result as string;
      if (baseResponse.data.message === 'No transactions found' || result === 'No transactions found') {
        return [];
      }
      // Check for rate limit error - throw to trigger retry
      if (result?.includes?.('rate limit') || result?.includes?.('Max calls')) {
        throw new ApiError('Rate limit reached', 429, baseResponse.data);
      }
      this.logger.warn({ message: baseResponse.data.message, result }, 'Etherscan returned error');
      return [];
    }

    if (!Array.isArray(baseResponse.data.result)) {
      return [];
    }

    const transfers: ERC20Transfer[] = [];
    for (const transfer of baseResponse.data.result) {
      const parsed = ERC20TransferSchema.safeParse(transfer);
      if (parsed.success) {
        transfers.push(parsed.data);
      } else {
        this.logger.debug({ transfer, errors: parsed.error.errors }, 'Skipping invalid transfer');
      }
    }

    return transfers;
  }
}
