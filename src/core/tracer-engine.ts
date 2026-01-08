import { PriorityQueue } from './priority-queue.js';
import { TransactionProcessor } from './transaction-processor.js';
import { EtherscanClient } from '../api/etherscan.js';
import { PriceService } from '../services/price.js';
import { CheckpointManager } from '../services/checkpoint.js';
import { getLogger } from '../utils/logger.js';
import { daysAgoTimestamp } from '../utils/conversion.js';
import { getAddressLabel } from '../utils/address.js';
import type { TraceConfig } from '../types/config.js';
import type { Edge, Node, Graph, AddressQueueEntry, TraceStats } from '../types/graph.js';
import { CHECKPOINT_VERSION, type Checkpoint } from '../types/checkpoint.js';

export interface TraceResult {
  graph: Graph;
  stats: TraceStats;
}

export interface TracerEngineConfig {
  etherscan: EtherscanClient;
  priceService: PriceService;
  traceConfig: TraceConfig;
  checkpointManager?: CheckpointManager;
  resumeFromCheckpoint?: boolean;
}

export class TracerEngine {
  private etherscan: EtherscanClient;
  private priceService: PriceService;
  private config: TraceConfig;
  private processor: TransactionProcessor;
  private checkpointManager?: CheckpointManager;
  private resumeFromCheckpoint: boolean;
  private logger = getLogger();

  private queue: PriorityQueue<AddressQueueEntry>;
  private visitedAddresses: Set<string>;
  private edges: Edge[];
  private nodeMap: Map<string, Node>;
  private stats: TraceStats;

  private startBlock: number = 0;
  private ethPriceUsd: number = 0;
  private addressesProcessedSinceCheckpoint: number = 0;
  private readonly CHECKPOINT_INTERVAL = 1;

  constructor(config: TracerEngineConfig) {
    this.etherscan = config.etherscan;
    this.priceService = config.priceService;
    this.config = config.traceConfig;
    this.processor = new TransactionProcessor();
    this.checkpointManager = config.checkpointManager;
    this.resumeFromCheckpoint = config.resumeFromCheckpoint ?? false;

    this.queue = new PriorityQueue<AddressQueueEntry>();
    this.visitedAddresses = new Set();
    this.edges = [];
    this.nodeMap = new Map();
    this.stats = {
      totalAddresses: 0,
      totalEdges: 0,
      totalInflowUsd: 0,
      totalOutflowUsd: 0,
      apiCallsMade: 0,
      startTime: Date.now(),
    };
  }

  async execute(): Promise<TraceResult> {
    this.logger.info({ address: this.config.address }, 'Starting trace execution');

    let restored = false;
    if (this.resumeFromCheckpoint && this.checkpointManager?.exists()) {
      restored = await this.tryRestoreFromCheckpoint();
    }

    if (!restored) {
      await this.initialize();

      this.queue.enqueue(
        {
          address: this.config.address.toLowerCase(),
          hopDepth: 0,
          cumulativeUsdValue: 0,
          parentAddress: null,
        },
        Infinity
      );
    }

    await this.processQueue();

    this.stats.endTime = Date.now();
    this.stats.totalAddresses = this.visitedAddresses.size;
    this.stats.totalEdges = this.edges.length;
    this.stats.apiCallsMade = this.etherscan.getRequestCount();

    const graph = this.buildGraph();

    this.checkpointManager?.delete();

    this.logger.info(
      {
        addresses: this.stats.totalAddresses,
        edges: this.stats.totalEdges,
        duration: this.stats.endTime - this.stats.startTime,
      },
      'Trace execution completed'
    );

    return { graph, stats: this.stats };
  }

  private async tryRestoreFromCheckpoint(): Promise<boolean> {
    const checkpoint = this.checkpointManager?.load();
    if (!checkpoint) {
      return false;
    }

    if (checkpoint.seedAddress.toLowerCase() !== this.config.address.toLowerCase()) {
      this.logger.warn(
        {
          checkpointSeed: checkpoint.seedAddress,
          currentSeed: this.config.address,
        },
        'Checkpoint seed address mismatch, starting fresh'
      );
      return false;
    }

    console.log('\n♻️  Restoring from checkpoint...');
    console.log(`   Last updated: ${checkpoint.lastUpdated}`);
    console.log(`   Visited addresses: ${checkpoint.visitedAddresses.length}`);
    console.log(`   Collected edges: ${checkpoint.collectedEdges.length}`);
    console.log(`   Pending queue: ${checkpoint.pendingQueue.length}`);

    this.visitedAddresses = new Set(checkpoint.visitedAddresses);
    this.edges = checkpoint.collectedEdges;
    this.ethPriceUsd = checkpoint.ethPriceUsd;
    this.startBlock = checkpoint.startBlock;
    this.stats.totalInflowUsd = checkpoint.stats.totalInflowUsd;
    this.stats.totalOutflowUsd = checkpoint.stats.totalOutflowUsd;

    for (const node of checkpoint.collectedNodes) {
      this.nodeMap.set(node.address, node);
    }

    this.queue.clear();
    for (const entry of checkpoint.pendingQueue) {
      this.queue.enqueue(entry.item, entry.priority);
    }

    this.logger.info(
      {
        visitedCount: this.visitedAddresses.size,
        pendingCount: this.queue.size(),
        edgeCount: this.edges.length,
      },
      'State restored from checkpoint'
    );

    console.log('');
    return true;
  }

  private saveCheckpoint(): void {
    if (!this.checkpointManager) {
      return;
    }

    const checkpoint: Checkpoint = {
      version: CHECKPOINT_VERSION,
      seedAddress: this.config.address.toLowerCase(),
      config: this.config,
      visitedAddresses: Array.from(this.visitedAddresses),
      pendingQueue: this.queue.toArray(),
      collectedEdges: this.edges,
      collectedNodes: Array.from(this.nodeMap.values()),
      lastUpdated: new Date().toISOString(),
      stats: {
        apiCallsMade: this.etherscan.getRequestCount(),
        transactionsProcessed: this.edges.length,
        addressesExplored: this.visitedAddresses.size,
        totalInflowUsd: this.stats.totalInflowUsd,
        totalOutflowUsd: this.stats.totalOutflowUsd,
      },
      ethPriceUsd: this.ethPriceUsd,
      startBlock: this.startBlock,
    };

    this.checkpointManager.save(checkpoint);
  }

  private async initialize(): Promise<void> {
    console.log('\n📊 Initializing trace...\n');

    this.ethPriceUsd = await this.priceService.getEthPrice();
    console.log(`   ETH Price: $${this.ethPriceUsd.toLocaleString()}`);

    const startTimestamp = daysAgoTimestamp(this.config.days);
    this.startBlock = await this.etherscan.getBlockNumberByTimestamp(startTimestamp, 'after');
    console.log(`   Start Block: ${this.startBlock.toLocaleString()} (${this.config.days} days ago)`);

    const isContract = await this.etherscan.isContract(this.config.address);
    this.addNode(this.config.address, isContract);
    console.log(`   Seed Address: ${isContract ? 'Contract' : 'EOA'}`);
    console.log('');
  }

  private async processQueue(): Promise<void> {
    console.log('🔍 Tracing value flows...\n');

    while (!this.queue.isEmpty()) {
      const entry = this.queue.dequeue()!;

      if (this.visitedAddresses.has(entry.address)) {
        continue;
      }

      this.visitedAddresses.add(entry.address);

      const indent = '   '.repeat(entry.hopDepth);
      const label = getAddressLabel(entry.address);
      const displayAddr = label
        ? `${entry.address.slice(0, 10)}... (${label})`
        : `${entry.address.slice(0, 10)}...`;

      console.log(
        `${indent}📍 Hop ${entry.hopDepth}: ${displayAddr}`
      );

      await this.processAddress(entry);

      this.addressesProcessedSinceCheckpoint++;
      if (this.addressesProcessedSinceCheckpoint >= this.CHECKPOINT_INTERVAL) {
        this.saveCheckpoint();
        this.addressesProcessedSinceCheckpoint = 0;
      }

      console.log(
        `${indent}   └─ Edges: ${this.edges.length}, Queue: ${this.queue.size()}`
      );
    }

    console.log('');
  }

  private async processAddress(entry: AddressQueueEntry): Promise<void> {
    const { address, hopDepth } = entry;

    // Sequential requests to avoid rate limiting issues
    const ethTxs = await this.etherscan.getAllEthTransactions(address, this.startBlock);
    const erc20Transfers = await this.etherscan.getAllErc20Transfers(address, this.startBlock);

    if (ethTxs.length === 0 && erc20Transfers.length === 0) {
      this.logger.debug({ address }, 'No transactions found');
      return;
    }

    const uniqueTokens = [...new Set(erc20Transfers.map((t) => t.contractAddress.toLowerCase()))];
    const tokenPrices = await this.priceService.getTokenPrices(uniqueTokens);

    const processed = this.processor.processAllTransactions(
      ethTxs,
      erc20Transfers,
      address,
      this.ethPriceUsd,
      tokenPrices,
      this.config.minUsd
    );

    for (const tx of processed) {
      this.edges.push(tx.edge);

      if (tx.direction === 'inflow') {
        this.stats.totalInflowUsd += tx.usdValue;
      } else {
        this.stats.totalOutflowUsd += tx.usdValue;
      }

      if (!this.nodeMap.has(tx.counterparty)) {
        const isContract = await this.etherscan.isContract(tx.counterparty);
        this.addNode(tx.counterparty, isContract);
      }

      if (!this.visitedAddresses.has(tx.counterparty) && hopDepth < this.config.hops) {
        this.queue.enqueue(
          {
            address: tx.counterparty,
            hopDepth: hopDepth + 1,
            cumulativeUsdValue: tx.usdValue,
            parentAddress: address,
          },
          tx.usdValue
        );
      }
    }

    this.logger.debug(
      {
        address,
        ethTxs: ethTxs.length,
        erc20Transfers: erc20Transfers.length,
        processed: processed.length,
      },
      'Processed address'
    );
  }

  private addNode(address: string, isContract: boolean): void {
    const normalizedAddress = address.toLowerCase();
    if (this.nodeMap.has(normalizedAddress)) {
      return;
    }

    const label = getAddressLabel(normalizedAddress);
    const node: Node = {
      address: normalizedAddress,
      is_contract: isContract,
      ...(label && { label }),
    };

    this.nodeMap.set(normalizedAddress, node);
  }

  private buildGraph(): Graph {
    const nodes = Array.from(this.nodeMap.values());

    const uniqueEdges = this.deduplicateEdges(this.edges);

    const metadata = {
      seed_address: this.config.address.toLowerCase(),
      trace_params: {
        days: this.config.days,
        hops: this.config.hops,
        min_usd: this.config.minUsd,
      },
      generated_at: new Date().toISOString(),
    };

    return {
      nodes,
      edges: uniqueEdges,
      metadata,
    };
  }

  private deduplicateEdges(edges: Edge[]): Edge[] {
    const edgeMap = new Map<string, Edge>();

    for (const edge of edges) {
      const key = `${edge.tx_hash}-${edge.asset.type}-${edge.asset.contract || 'ETH'}`;
      if (!edgeMap.has(key)) {
        edgeMap.set(key, edge);
      }
    }

    return Array.from(edgeMap.values()).sort((a, b) => b.timestamp - a.timestamp);
  }

  getState(): {
    visitedAddresses: string[];
    pendingQueue: AddressQueueEntry[];
    edges: Edge[];
    nodes: Node[];
  } {
    return {
      visitedAddresses: Array.from(this.visitedAddresses),
      pendingQueue: this.queue.getItems(),
      edges: this.edges,
      nodes: Array.from(this.nodeMap.values()),
    };
  }

  restoreState(state: {
    visitedAddresses: string[];
    pendingQueue: Array<{ item: AddressQueueEntry; priority: number }>;
    edges: Edge[];
    nodes: Node[];
  }): void {
    this.visitedAddresses = new Set(state.visitedAddresses);
    this.edges = state.edges;

    for (const node of state.nodes) {
      this.nodeMap.set(node.address, node);
    }

    this.queue.clear();
    for (const entry of state.pendingQueue) {
      this.queue.enqueue(entry.item, entry.priority);
    }

    this.logger.info(
      {
        visitedCount: this.visitedAddresses.size,
        pendingCount: this.queue.size(),
        edgeCount: this.edges.length,
      },
      'State restored'
    );
  }

  saveCheckpointOnShutdown(): void {
    if (!this.checkpointManager) {
      this.logger.warn('No checkpoint manager configured, cannot save checkpoint');
      return;
    }

    this.logger.info('Saving checkpoint due to shutdown signal');
    this.saveCheckpoint();
  }
}
