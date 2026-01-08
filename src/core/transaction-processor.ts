import BigNumber from 'bignumber.js';
import type { EthTransaction, ERC20Transfer } from '../types/api.js';
import type { Edge, Asset } from '../types/graph.js';
import { weiToEth, tokenToDecimal, calculateUsdValue } from '../utils/conversion.js';
import { areAddressesEqual } from '../utils/address.js';
import { getLogger } from '../utils/logger.js';

export interface ProcessedTransaction {
  edge: Edge;
  counterparty: string;
  direction: 'inflow' | 'outflow';
  usdValue: number;
}

export class TransactionProcessor {
  private logger = getLogger();

  processEthTransaction(
    tx: EthTransaction,
    currentAddress: string,
    ethPriceUsd: number
  ): ProcessedTransaction | null {
    if (tx.isError) {
      return null;
    }

    const value = new BigNumber(tx.value);
    if (value.isZero()) {
      return null;
    }

    if (areAddressesEqual(tx.from, tx.to)) {
      return null;
    }

    const isOutflow = areAddressesEqual(tx.from, currentAddress);
    const counterparty = isOutflow ? tx.to : tx.from;

    if (!counterparty || counterparty === '') {
      return null;
    }

    const ethAmount = weiToEth(tx.value);
    const usdValue = calculateUsdValue(ethAmount, ethPriceUsd);

    const asset: Asset = {
      type: 'ETH',
      symbol: 'ETH',
      decimals: 18,
    };

    const edge: Edge = {
      from: tx.from.toLowerCase(),
      to: tx.to.toLowerCase(),
      tx_hash: tx.hash,
      timestamp: parseInt(tx.timeStamp, 10),
      block_number: parseInt(tx.blockNumber, 10),
      asset,
      amount: tx.value,
      usd_value: usdValue,
    };

    return {
      edge,
      counterparty: counterparty.toLowerCase(),
      direction: isOutflow ? 'outflow' : 'inflow',
      usdValue,
    };
  }

  processErc20Transfer(
    transfer: ERC20Transfer,
    currentAddress: string,
    tokenPriceUsd: number
  ): ProcessedTransaction | null {
    const value = new BigNumber(transfer.value);
    if (value.isZero()) {
      return null;
    }

    if (areAddressesEqual(transfer.from, transfer.to)) {
      return null;
    }

    const isOutflow = areAddressesEqual(transfer.from, currentAddress);
    const counterparty = isOutflow ? transfer.to : transfer.from;

    if (!counterparty || counterparty === '') {
      return null;
    }

    const decimals = parseInt(transfer.tokenDecimal, 10) || 18;
    const tokenAmount = tokenToDecimal(transfer.value, decimals);
    const usdValue = calculateUsdValue(tokenAmount, tokenPriceUsd);

    const asset: Asset = {
      type: 'ERC20',
      contract: transfer.contractAddress.toLowerCase(),
      symbol: transfer.tokenSymbol || 'UNKNOWN',
      decimals,
    };

    const edge: Edge = {
      from: transfer.from.toLowerCase(),
      to: transfer.to.toLowerCase(),
      tx_hash: transfer.hash,
      timestamp: parseInt(transfer.timeStamp, 10),
      block_number: parseInt(transfer.blockNumber, 10),
      asset,
      amount: transfer.value,
      usd_value: usdValue,
    };

    return {
      edge,
      counterparty: counterparty.toLowerCase(),
      direction: isOutflow ? 'outflow' : 'inflow',
      usdValue,
    };
  }

  processAllTransactions(
    ethTxs: EthTransaction[],
    erc20Transfers: ERC20Transfer[],
    currentAddress: string,
    ethPriceUsd: number,
    tokenPrices: Map<string, number>,
    minUsdThreshold: number
  ): ProcessedTransaction[] {
    const processed: ProcessedTransaction[] = [];
    const seenTxHashes = new Set<string>();

    for (const tx of ethTxs) {
      const result = this.processEthTransaction(tx, currentAddress, ethPriceUsd);
      if (result && result.usdValue >= minUsdThreshold) {
        const key = `${result.edge.tx_hash}-ETH`;
        if (!seenTxHashes.has(key)) {
          seenTxHashes.add(key);
          processed.push(result);
        }
      }
    }

    for (const transfer of erc20Transfers) {
      const tokenPrice = tokenPrices.get(transfer.contractAddress.toLowerCase()) || 0;
      const result = this.processErc20Transfer(transfer, currentAddress, tokenPrice);

      if (result) {
        if (result.usdValue >= minUsdThreshold || (tokenPrice === 0 && result.usdValue === 0)) {
          const key = `${result.edge.tx_hash}-${transfer.contractAddress}`;
          if (!seenTxHashes.has(key)) {
            seenTxHashes.add(key);
            if (result.usdValue >= minUsdThreshold) {
              processed.push(result);
            } else if (tokenPrice === 0) {
              this.logger.debug(
                { hash: transfer.hash, token: transfer.tokenSymbol },
                'Skipping transfer with unknown token price'
              );
            }
          }
        }
      }
    }

    processed.sort((a, b) => b.usdValue - a.usdValue);

    return processed;
  }

  aggregateByCounterparty(
    transactions: ProcessedTransaction[]
  ): Map<string, { totalUsd: number; count: number; direction: 'inflow' | 'outflow' }> {
    const aggregated = new Map<
      string,
      { totalUsd: number; count: number; direction: 'inflow' | 'outflow' }
    >();

    for (const tx of transactions) {
      const existing = aggregated.get(tx.counterparty);
      if (existing) {
        existing.totalUsd += tx.usdValue;
        existing.count += 1;
      } else {
        aggregated.set(tx.counterparty, {
          totalUsd: tx.usdValue,
          count: 1,
          direction: tx.direction,
        });
      }
    }

    return aggregated;
  }
}
