import {
  getAddressLabel,
  isMixerAddress,
  isExchangeAddress,
  isDeFiAddress,
} from '../utils/address.js';
import type { Graph, Edge } from '../types/graph.js';

export interface WalletCharacterization {
  primaryType: WalletType;
  secondaryTypes: WalletType[];
  riskIndicators: RiskIndicator[];
  activityPatterns: ActivityPattern[];
  summary: string;
}

export type WalletType =
  | 'exchange'
  | 'defi_user'
  | 'whale'
  | 'distributor'
  | 'collector'
  | 'high_volume_trader'
  | 'privacy_user'
  | 'bridge_user'
  | 'unknown';

export type RiskIndicator =
  | 'mixer_interaction'
  | 'high_value_transactions'
  | 'rapid_movement'
  | 'unusual_patterns';

export type ActivityPattern =
  | 'frequent_small_transactions'
  | 'infrequent_large_transactions'
  | 'regular_periodic_activity'
  | 'burst_activity'
  | 'dormant_then_active';

interface FlowStats {
  totalInflow: number;
  totalOutflow: number;
  inflowCount: number;
  outflowCount: number;
  uniqueCounterparties: number;
  avgTransactionSize: number;
  maxTransactionSize: number;
  exchangeInteractions: number;
  defiInteractions: number;
  mixerInteractions: number;
  bridgeInteractions: number;
}

export class WalletCharacterizer {
  characterize(graph: Graph): WalletCharacterization {
    const seedAddress = graph.metadata.seed_address.toLowerCase();
    const stats = this.calculateFlowStats(graph, seedAddress);

    const types = this.classifyWalletTypes(stats, graph, seedAddress);
    const riskIndicators = this.identifyRiskIndicators(stats, graph, seedAddress);
    const activityPatterns = this.identifyActivityPatterns(stats, graph, seedAddress);

    const primaryType = types[0] || 'unknown';
    const secondaryTypes = types.slice(1);

    const summary = this.generateSummary(
      primaryType,
      secondaryTypes,
      riskIndicators,
      activityPatterns,
      stats
    );

    return {
      primaryType,
      secondaryTypes,
      riskIndicators,
      activityPatterns,
      summary,
    };
  }

  private calculateFlowStats(graph: Graph, seedAddress: string): FlowStats {
    let totalInflow = 0;
    let totalOutflow = 0;
    let inflowCount = 0;
    let outflowCount = 0;
    let maxTransactionSize = 0;
    let exchangeInteractions = 0;
    let defiInteractions = 0;
    let mixerInteractions = 0;
    let bridgeInteractions = 0;

    const counterparties = new Set<string>();

    for (const edge of graph.edges) {
      const isInflow = edge.to.toLowerCase() === seedAddress;
      const isOutflow = edge.from.toLowerCase() === seedAddress;
      const counterparty = isInflow ? edge.from : edge.to;

      counterparties.add(counterparty.toLowerCase());

      if (isInflow) {
        totalInflow += edge.usd_value;
        inflowCount++;
      }
      if (isOutflow) {
        totalOutflow += edge.usd_value;
        outflowCount++;
      }

      maxTransactionSize = Math.max(maxTransactionSize, edge.usd_value);

      if (isExchangeAddress(counterparty)) {
        exchangeInteractions++;
      }
      if (isDeFiAddress(counterparty)) {
        defiInteractions++;
      }
      if (isMixerAddress(counterparty)) {
        mixerInteractions++;
      }

      const label = getAddressLabel(counterparty);
      if (label?.toLowerCase().includes('bridge') || label?.toLowerCase().includes('gateway')) {
        bridgeInteractions++;
      }
    }

    const totalCount = inflowCount + outflowCount;
    const avgTransactionSize = totalCount > 0
      ? (totalInflow + totalOutflow) / totalCount
      : 0;

    return {
      totalInflow,
      totalOutflow,
      inflowCount,
      outflowCount,
      uniqueCounterparties: counterparties.size,
      avgTransactionSize,
      maxTransactionSize,
      exchangeInteractions,
      defiInteractions,
      mixerInteractions,
      bridgeInteractions,
    };
  }

  private classifyWalletTypes(
    stats: FlowStats,
    _graph: Graph,
    _seedAddress: string
  ): WalletType[] {
    const types: WalletType[] = [];
    const txCount = stats.inflowCount + stats.outflowCount;

    if (txCount > 100 && stats.uniqueCounterparties > 50) {
      types.push('high_volume_trader');
    }

    if (stats.mixerInteractions > 0) {
      types.push('privacy_user');
    }

    if (stats.defiInteractions > 2 || stats.defiInteractions / txCount > 0.1) {
      types.push('defi_user');
    }

    if (stats.exchangeInteractions > 3 || stats.exchangeInteractions / txCount > 0.2) {
      types.push('exchange');
    }

    if (stats.bridgeInteractions > 0) {
      types.push('bridge_user');
    }

    const isDistributor =
      stats.inflowCount < stats.outflowCount * 0.3 &&
      stats.totalInflow > stats.totalOutflow * 0.8 &&
      stats.outflowCount > 10;
    if (isDistributor) types.push('distributor');

    const isCollector =
      stats.outflowCount < stats.inflowCount * 0.3 &&
      stats.totalOutflow > stats.totalInflow * 0.8 &&
      stats.inflowCount > 10;
    if (isCollector) types.push('collector');

    const isWhale =
      stats.maxTransactionSize > 100000 &&
      stats.uniqueCounterparties < 20 &&
      stats.avgTransactionSize > 10000;
    if (isWhale) types.push('whale');

    if (types.length === 0) types.push('unknown');

    return types;
  }

  private identifyRiskIndicators(
    stats: FlowStats,
    graph: Graph,
    seedAddress: string
  ): RiskIndicator[] {
    const indicators: RiskIndicator[] = [];

    if (stats.mixerInteractions > 0) indicators.push('mixer_interaction');
    if (stats.maxTransactionSize > 1_000_000) indicators.push('high_value_transactions');

    const seedEdges = graph.edges.filter(
      (e) => e.from.toLowerCase() === seedAddress || e.to.toLowerCase() === seedAddress
    );

    if (seedEdges.length > 1) {
      const sorted = [...seedEdges].sort((a, b) => a.timestamp - b.timestamp);
      let rapid = 0;

      for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i].timestamp - sorted[i - 1].timestamp;
        if (gap < 600 && sorted[i].usd_value > 10000) rapid++;
      }

      if (rapid > 3) indicators.push('rapid_movement');
    }

    return indicators;
  }

  private identifyActivityPatterns(
    stats: FlowStats,
    graph: Graph,
    seedAddress: string
  ): ActivityPattern[] {
    const patterns: ActivityPattern[] = [];
    const txCount = stats.inflowCount + stats.outflowCount;

    if (txCount > 50 && stats.avgTransactionSize < 1000) {
      patterns.push('frequent_small_transactions');
    }

    if (txCount < 20 && stats.avgTransactionSize > 50000) {
      patterns.push('infrequent_large_transactions');
    }

    const seedEdges = graph.edges.filter(
      (e) => e.from.toLowerCase() === seedAddress || e.to.toLowerCase() === seedAddress
    );

    if (seedEdges.length > 5) {
      const sorted = [...seedEdges].sort((a, b) => a.timestamp - b.timestamp);
      const span = sorted[sorted.length - 1].timestamp - sorted[0].timestamp;
      const avgGap = span / (sorted.length - 1);

      let bursts = 0;
      let gaps = 0;

      for (let i = 1; i < sorted.length; i++) {
        const gap = sorted[i].timestamp - sorted[i - 1].timestamp;
        if (gap < avgGap * 0.2) bursts++;
        else if (gap > avgGap * 3) gaps++;
      }

      if (bursts > sorted.length * 0.3 && gaps > 2) {
        patterns.push('burst_activity');
      }
    }

    return patterns;
  }

  private generateSummary(
    primaryType: WalletType,
    secondaryTypes: WalletType[],
    riskIndicators: RiskIndicator[],
    _activityPatterns: ActivityPattern[],
    stats: FlowStats
  ): string {
    const parts: string[] = [];

    const typeDesc: Record<WalletType, string> = {
      exchange: 'a centralized exchange or exchange-affiliated wallet',
      defi_user: 'an active DeFi participant',
      whale: 'a high-value holder (whale)',
      distributor: 'a distribution or payroll wallet',
      collector: 'a collection or aggregation wallet',
      high_volume_trader: 'a high-volume trading entity',
      privacy_user: 'a privacy-conscious user',
      bridge_user: 'a cross-chain bridge user',
      unknown: 'an unclassified wallet',
    };

    let entityPara = `Based on transaction analysis, this wallet appears to be ${typeDesc[primaryType]}.`;
    if (secondaryTypes.length > 0) {
      entityPara += ` Secondary characteristics suggest it may also function as ${secondaryTypes.map((t) => typeDesc[t]).join(', ')}.`;
    }
    parts.push(entityPara);

    const volume = stats.totalInflow + stats.totalOutflow;
    const net = stats.totalInflow - stats.totalOutflow;
    const txCount = stats.inflowCount + stats.outflowCount;

    parts.push(
      `The wallet has processed ${txCount} transactions with a total volume of $${this.fmt(volume)}. ` +
      `It is a ${net > 0 ? 'net receiver' : 'net sender'} of funds with ${stats.inflowCount} inflows ($${this.fmt(stats.totalInflow)}) ` +
      `and ${stats.outflowCount} outflows ($${this.fmt(stats.totalOutflow)}). ` +
      `Average tx size is $${this.fmt(stats.avgTransactionSize)}, largest was $${this.fmt(stats.maxTransactionSize)}.`
    );

    const interactions: string[] = [];
    if (stats.exchangeInteractions > 0) interactions.push(`${stats.exchangeInteractions} exchange`);
    if (stats.defiInteractions > 0) interactions.push(`${stats.defiInteractions} DeFi`);
    if (stats.bridgeInteractions > 0) interactions.push(`${stats.bridgeInteractions} bridge`);

    if (interactions.length > 0) {
      parts.push(`Notable interactions: ${interactions.join(', ')}.`);
    }

    if (riskIndicators.length > 0) {
      const riskDesc: Record<RiskIndicator, string> = {
        mixer_interaction: 'interactions with mixing services (Tornado Cash)',
        high_value_transactions: 'high-value transactions (>$1M)',
        rapid_movement: 'rapid fund movements suggesting layered transactions',
        unusual_patterns: 'unusual transaction patterns',
      };
      parts.push(`**Risk Indicators:** ${riskIndicators.map((r) => riskDesc[r]).join('; ')}. May warrant additional scrutiny.`);
    }

    return parts.join('\n\n');
  }

  private fmt(n: number): string {
    if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(2) + 'K';
    return n.toFixed(2);
  }
}
