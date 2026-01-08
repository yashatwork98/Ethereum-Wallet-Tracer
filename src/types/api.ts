import { z } from 'zod';

const addressSchema = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/, 'Invalid Ethereum address')
  .transform((addr) => addr.toLowerCase());

const hashSchema = z.string().regex(/^0x[0-9a-fA-F]{64}$/, 'Invalid transaction hash');

const numericStringSchema = z.string().regex(/^\d+$/, 'Must be a numeric string');

export const EthTransactionSchema = z.object({
  hash: hashSchema,
  blockNumber: numericStringSchema,
  timeStamp: numericStringSchema,
  from: addressSchema,
  to: z.string().transform((addr) => addr.toLowerCase()),
  value: numericStringSchema,
  gas: numericStringSchema,
  gasPrice: numericStringSchema,
  gasUsed: numericStringSchema,
  isError: z.enum(['0', '1']).transform((v) => v === '1'),
  txreceipt_status: z.enum(['0', '1', '']).optional(),
  input: z.string(),
  nonce: numericStringSchema.optional(),
  contractAddress: z.string().optional(),
  cumulativeGasUsed: numericStringSchema.optional(),
  confirmations: numericStringSchema.optional(),
});

export type EthTransaction = z.infer<typeof EthTransactionSchema>;

export const ERC20TransferSchema = z.object({
  hash: hashSchema,
  blockNumber: numericStringSchema,
  timeStamp: numericStringSchema,
  from: addressSchema,
  to: z.string().transform((addr) => addr.toLowerCase()),
  value: numericStringSchema,
  contractAddress: addressSchema,
  tokenName: z.string(),
  tokenSymbol: z.string(),
  tokenDecimal: numericStringSchema,
  gas: numericStringSchema,
  gasPrice: numericStringSchema,
  gasUsed: numericStringSchema,
  nonce: numericStringSchema.optional(),
  transactionIndex: numericStringSchema.optional(),
  cumulativeGasUsed: numericStringSchema.optional(),
  confirmations: numericStringSchema.optional(),
  input: z.string().optional(),
});

export type ERC20Transfer = z.infer<typeof ERC20TransferSchema>;

export const EtherscanBaseResponseSchema = z.object({
  status: z.enum(['0', '1']),
  message: z.string(),
  result: z.unknown(),
});

export type EtherscanBaseResponse = z.infer<typeof EtherscanBaseResponseSchema>;

export const EthPriceResultSchema = z.object({
  ethbtc: z.string(),
  ethbtc_timestamp: z.string(),
  ethusd: z.string(),
  ethusd_timestamp: z.string(),
});

export type EthPriceResult = z.infer<typeof EthPriceResultSchema>;

export const CoinGeckoPriceSchema = z.record(
  z.string(),
  z.object({
    usd: z.number().optional(),
    usd_market_cap: z.number().optional(),
    usd_24h_vol: z.number().optional(),
    usd_24h_change: z.number().optional(),
    last_updated_at: z.number().optional(),
  })
);

export type CoinGeckoPrice = z.infer<typeof CoinGeckoPriceSchema>;

export interface PaginationOptions {
  page?: number;
  offset?: number;
  startBlock?: number;
  endBlock?: number;
  sort?: 'asc' | 'desc';
}

export interface TokenMetadata {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
}
