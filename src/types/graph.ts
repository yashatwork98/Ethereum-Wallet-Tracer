import { z } from 'zod';

export const AssetTypeSchema = z.enum(['ETH', 'ERC20']);
export type AssetType = z.infer<typeof AssetTypeSchema>;

export const AssetSchema = z.object({
  type: AssetTypeSchema,
  contract: z.string().optional(),
  symbol: z.string(),
  decimals: z.number().int().min(0).max(18),
});

export type Asset = z.infer<typeof AssetSchema>;

export const NodeSchema = z.object({
  address: z.string(),
  is_contract: z.boolean().optional(),
  label: z.string().optional(),
});

export type Node = z.infer<typeof NodeSchema>;

export const EdgeSchema = z.object({
  from: z.string(),
  to: z.string(),
  tx_hash: z.string(),
  timestamp: z.number(),
  block_number: z.number(),
  asset: AssetSchema,
  amount: z.string(),
  usd_value: z.number(),
});

export type Edge = z.infer<typeof EdgeSchema>;

export const TraceMetadataSchema = z.object({
  seed_address: z.string(),
  trace_params: z.object({
    days: z.number(),
    hops: z.number(),
    min_usd: z.number(),
  }),
  generated_at: z.string(),
});

export type TraceMetadata = z.infer<typeof TraceMetadataSchema>;

export const GraphSchema = z.object({
  nodes: z.array(NodeSchema),
  edges: z.array(EdgeSchema),
  metadata: TraceMetadataSchema,
});

export type Graph = z.infer<typeof GraphSchema>;

export interface AddressQueueEntry {
  address: string;
  hopDepth: number;
  cumulativeUsdValue: number;
  parentAddress: string | null;
}

export interface FlowSummary {
  address: string;
  totalUsd: number;
  txCount: number;
  primaryAsset: string;
  firstSeen: number;
  lastSeen: number;
}

export interface TraceStats {
  totalAddresses: number;
  totalEdges: number;
  totalInflowUsd: number;
  totalOutflowUsd: number;
  apiCallsMade: number;
  startTime: number;
  endTime?: number;
}
