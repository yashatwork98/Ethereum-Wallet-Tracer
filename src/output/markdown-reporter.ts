import { getAddressLabel } from '../utils/address.js';
import { formatUsdFull, formatUsdCompact } from '../utils/conversion.js';
import { WalletCharacterizer } from './wallet-characterizer.js';
import type { Graph, TraceStats } from '../types/graph.js';

interface AddressAggregate {
  address: string;
  totalUsd: number;
  txCount: number;
  primaryAsset: string;
  label?: string;
}

export class MarkdownReporter {
  private characterizer: WalletCharacterizer;

  constructor() {
    this.characterizer = new WalletCharacterizer();
  }

  generateReport(graph: Graph, stats: TraceStats): string {
    const sections: string[] = [];

    sections.push(this.generateHeader(graph));
    sections.push(this.generateSummary(graph, stats));
    sections.push(this.generateStatistics(graph, stats));
    sections.push(this.generateWalletCharacterization(graph));
    sections.push(this.generateTopInflows(graph));
    sections.push(this.generateTopOutflows(graph));
    sections.push(this.generateAddressList(graph));
    sections.push(this.generateTopTransactions(graph));
    sections.push(this.generateLimitations());
    sections.push(this.generateFooter(graph));

    return sections.join('\n\n');
  }

  private generateHeader(graph: Graph): string {
    const seedAddr = graph.metadata.seed_address;
    const label = getAddressLabel(seedAddr);
    const displayAddr = label ? `${seedAddr} (${label})` : seedAddr;

    return `# Wallet Trace Report

## Seed Address
\`${displayAddr}\``;
  }

  private generateSummary(graph: Graph, stats: TraceStats): string {
    const { trace_params } = graph.metadata;
    const duration = stats.endTime
      ? ((stats.endTime - stats.startTime) / 1000).toFixed(1)
      : 'N/A';

    return `## Trace Parameters

| Parameter | Value |
|-----------|-------|
| Time Window | ${trace_params.days} days |
| Max Hops | ${trace_params.hops} |
| Min USD Threshold | ${formatUsdFull(trace_params.min_usd)} |
| Generated At | ${graph.metadata.generated_at} |
| Duration | ${duration}s |`;
  }

  private generateStatistics(graph: Graph, stats: TraceStats): string {
    const contracts = graph.nodes.filter((n) => n.is_contract).length;
    const eoas = graph.nodes.length - contracts;

    return `## Summary Statistics

| Metric | Value |
|--------|-------|
| Total Addresses | ${graph.nodes.length} |
| EOAs | ${eoas} |
| Contracts | ${contracts} |
| Total Edges | ${graph.edges.length} |
| Total Inflow | ${formatUsdFull(stats.totalInflowUsd)} |
| Total Outflow | ${formatUsdFull(stats.totalOutflowUsd)} |
| API Calls Made | ${stats.apiCallsMade} |`;
  }

  private generateWalletCharacterization(graph: Graph): string {
    const characterization = this.characterizer.characterize(graph);

    const typeLabels: Record<string, string> = {
      exchange: 'Exchange/CEX',
      defi_user: 'DeFi User',
      whale: 'Whale',
      distributor: 'Distributor',
      collector: 'Collector',
      high_volume_trader: 'High-Volume Trader',
      privacy_user: 'Privacy User',
      bridge_user: 'Bridge User',
      unknown: 'Unknown',
    };

    const riskLabels: Record<string, string> = {
      mixer_interaction: 'Mixer Interaction',
      high_value_transactions: 'High-Value Transactions',
      rapid_movement: 'Rapid Fund Movement',
      unusual_patterns: 'Unusual Patterns',
    };

    let section = `## Wallet Characterization

### Classification

| Attribute | Value |
|-----------|-------|
| Primary Type | **${typeLabels[characterization.primaryType]}** |`;

    if (characterization.secondaryTypes.length > 0) {
      const secondaryLabels = characterization.secondaryTypes
        .map((t) => typeLabels[t])
        .join(', ');
      section += `\n| Secondary Types | ${secondaryLabels} |`;
    }

    if (characterization.riskIndicators.length > 0) {
      const riskBadges = characterization.riskIndicators
        .map((r) => `\`${riskLabels[r]}\``)
        .join(' ');
      section += `\n| Risk Indicators | ${riskBadges} |`;
    } else {
      section += `\n| Risk Indicators | None detected |`;
    }

    section += `\n\n### Analysis\n\n${characterization.summary}`;

    return section;
  }

  private generateLimitations(): string {
    return `## Limitations & Notes

### Data Constraints
- Transaction data is limited to the configured time window and USD threshold
- Only ETH and ERC-20 token transfers are tracked; internal transactions and NFTs are excluded
- Token prices are fetched at trace time, not at historical transaction time
- The 10,000 transaction limit per address may truncate highly active wallets

### Analysis Caveats
- Wallet characterization is heuristic-based and should not be considered definitive
- Risk indicators are for informational purposes and do not constitute financial or legal advice
- Contract interactions may be misclassified if the contract is not in the known address database
- Cross-chain activity is not captured unless it involves known bridge contracts

### Recommendations
- Verify significant findings against Etherscan or other blockchain explorers
- Consider expanding the hop depth for more comprehensive analysis
- For compliance purposes, consult with qualified professionals`;
  }

  private generateTopInflows(graph: Graph): string {
    const seedAddress = graph.metadata.seed_address.toLowerCase();
    const inflows = graph.edges.filter(
      (e) => e.to.toLowerCase() === seedAddress
    );

    const aggregated = this.aggregateByAddress(inflows, 'from');
    const top10 = aggregated.slice(0, 10);

    if (top10.length === 0) {
      return `## Top 10 Inflow Sources

_No inflows found._`;
    }

    const rows = top10.map((item, index) => {
      const displayAddr = item.label
        ? `\`${item.address.slice(0, 10)}...\` (${item.label})`
        : `\`${item.address.slice(0, 10)}...\``;
      return `| ${index + 1} | ${displayAddr} | ${formatUsdCompact(item.totalUsd)} | ${item.txCount} | ${item.primaryAsset} |`;
    });

    return `## Top 10 Inflow Sources

| Rank | Address | Total USD | Tx Count | Primary Asset |
|------|---------|-----------|----------|---------------|
${rows.join('\n')}`;
  }

  private generateTopOutflows(graph: Graph): string {
    const seedAddress = graph.metadata.seed_address.toLowerCase();
    const outflows = graph.edges.filter(
      (e) => e.from.toLowerCase() === seedAddress
    );

    const aggregated = this.aggregateByAddress(outflows, 'to');
    const top10 = aggregated.slice(0, 10);

    if (top10.length === 0) {
      return `## Top 10 Outflow Destinations

_No outflows found._`;
    }

    const rows = top10.map((item, index) => {
      const displayAddr = item.label
        ? `\`${item.address.slice(0, 10)}...\` (${item.label})`
        : `\`${item.address.slice(0, 10)}...\``;
      return `| ${index + 1} | ${displayAddr} | ${formatUsdCompact(item.totalUsd)} | ${item.txCount} | ${item.primaryAsset} |`;
    });

    return `## Top 10 Outflow Destinations

| Rank | Address | Total USD | Tx Count | Primary Asset |
|------|---------|-----------|----------|---------------|
${rows.join('\n')}`;
  }

  private generateAddressList(graph: Graph): string {
    const addressStats = new Map<
      string,
      { inflow: number; outflow: number; txCount: number; isContract: boolean }
    >();

    for (const node of graph.nodes) {
      addressStats.set(node.address.toLowerCase(), {
        inflow: 0,
        outflow: 0,
        txCount: 0,
        isContract: node.is_contract ?? false,
      });
    }

    for (const edge of graph.edges) {
      const fromStats = addressStats.get(edge.from.toLowerCase());
      const toStats = addressStats.get(edge.to.toLowerCase());

      if (fromStats) {
        fromStats.outflow += edge.usd_value;
        fromStats.txCount++;
      }
      if (toStats) {
        toStats.inflow += edge.usd_value;
        toStats.txCount++;
      }
    }

    const sorted = Array.from(addressStats.entries())
      .map(([address, data]) => ({
        address,
        ...data,
        netFlow: data.inflow - data.outflow,
      }))
      .sort((a, b) => Math.abs(b.netFlow) - Math.abs(a.netFlow))
      .slice(0, 20);

    const rows = sorted.map((item) => {
      const label = getAddressLabel(item.address);
      const displayAddr = label
        ? `\`${item.address.slice(0, 10)}...\` (${label})`
        : `\`${item.address.slice(0, 10)}...\``;
      const type = item.isContract ? '📜 Contract' : '👤 EOA';
      const netFlowStr =
        item.netFlow >= 0
          ? `+${formatUsdCompact(item.netFlow)}`
          : `-${formatUsdCompact(Math.abs(item.netFlow))}`;
      return `| ${displayAddr} | ${type} | ${formatUsdCompact(item.inflow)} | ${formatUsdCompact(item.outflow)} | ${netFlowStr} | ${item.txCount} |`;
    });

    return `## Address Overview (Top 20 by Net Flow)

| Address | Type | Inflow | Outflow | Net Flow | Tx Count |
|---------|------|--------|---------|----------|----------|
${rows.join('\n')}`;
  }

  private generateTopTransactions(graph: Graph): string {
    const sorted = [...graph.edges].sort((a, b) => b.usd_value - a.usd_value);
    const top10 = sorted.slice(0, 10);

    if (top10.length === 0) {
      return `## Top 10 Transactions by Value

_No transactions found._`;
    }

    const rows = top10.map((edge, index) => {
      const fromLabel = getAddressLabel(edge.from);
      const toLabel = getAddressLabel(edge.to);
      const fromDisplay = fromLabel
        ? `\`${edge.from.slice(0, 8)}...\` (${fromLabel})`
        : `\`${edge.from.slice(0, 8)}...\``;
      const toDisplay = toLabel
        ? `\`${edge.to.slice(0, 8)}...\` (${toLabel})`
        : `\`${edge.to.slice(0, 8)}...\``;
      const date = new Date(edge.timestamp * 1000).toISOString().split('T')[0];
      const txLink = `[${edge.tx_hash.slice(0, 10)}...](https://etherscan.io/tx/${edge.tx_hash})`;

      return `| ${index + 1} | ${fromDisplay} | ${toDisplay} | ${formatUsdCompact(edge.usd_value)} | ${edge.asset.symbol} | ${date} | ${txLink} |`;
    });

    return `## Top 10 Transactions by Value

| Rank | From | To | USD Value | Asset | Date | Tx Hash |
|------|------|-----|-----------|-------|------|---------|
${rows.join('\n')}`;
  }

  private generateFooter(graph: Graph): string {
    return `---

*Report generated by Ethereum Wallet Tracer*

*Seed Address: \`${graph.metadata.seed_address}\`*`;
  }

  private aggregateByAddress(
    edges: typeof graph.edges,
    field: 'from' | 'to'
  ): AddressAggregate[] {
    const aggregate = new Map<string, AddressAggregate>();

    for (const edge of edges) {
      const address = edge[field].toLowerCase();
      const existing = aggregate.get(address);

      if (existing) {
        existing.totalUsd += edge.usd_value;
        existing.txCount++;
        if (edge.usd_value > (aggregate.get(address)?.totalUsd ?? 0) / 2) {
          existing.primaryAsset = edge.asset.symbol;
        }
      } else {
        aggregate.set(address, {
          address,
          totalUsd: edge.usd_value,
          txCount: 1,
          primaryAsset: edge.asset.symbol,
          label: getAddressLabel(address),
        });
      }
    }

    return Array.from(aggregate.values()).sort(
      (a, b) => b.totalUsd - a.totalUsd
    );
  }
}

declare const graph: Graph;
