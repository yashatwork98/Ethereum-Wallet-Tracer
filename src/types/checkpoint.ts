import { z } from 'zod';
import { TraceConfigSchema } from './config.js';
import { NodeSchema, EdgeSchema } from './graph.js';

export const CHECKPOINT_VERSION = 1;

export const QueueEntrySchema = z.object({
  address: z.string(),
  hopDepth: z.number(),
  cumulativeUsdValue: z.number(),
  parentAddress: z.string().nullable(),
});

export const CheckpointStatsSchema = z.object({
  apiCallsMade: z.number(),
  transactionsProcessed: z.number(),
  addressesExplored: z.number(),
  totalInflowUsd: z.number(),
  totalOutflowUsd: z.number(),
});

export const CheckpointSchema = z.object({
  version: z.number(),
  seedAddress: z.string(),
  config: TraceConfigSchema,
  visitedAddresses: z.array(z.string()),
  pendingQueue: z.array(
    z.object({
      item: QueueEntrySchema,
      priority: z.number(),
    })
  ),
  collectedEdges: z.array(EdgeSchema),
  collectedNodes: z.array(NodeSchema),
  lastUpdated: z.string(),
  stats: CheckpointStatsSchema,
  ethPriceUsd: z.number(),
  startBlock: z.number(),
});

export type QueueEntry = z.infer<typeof QueueEntrySchema>;
export type CheckpointStats = z.infer<typeof CheckpointStatsSchema>;
export type Checkpoint = z.infer<typeof CheckpointSchema>;
