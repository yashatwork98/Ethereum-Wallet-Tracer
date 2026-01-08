import BigNumber from 'bignumber.js';

BigNumber.config({
  DECIMAL_PLACES: 18,
  ROUNDING_MODE: BigNumber.ROUND_DOWN,
  EXPONENTIAL_AT: [-50, 50],
});

const WEI_PER_ETH = new BigNumber('1e18');

export function weiToEth(wei: string | number | BigNumber): BigNumber {
  const weiBN = new BigNumber(wei);
  if (weiBN.isNaN()) {
    throw new Error(`Invalid wei value: ${wei}`);
  }
  return weiBN.dividedBy(WEI_PER_ETH);
}

export function ethToWei(eth: string | number | BigNumber): BigNumber {
  const ethBN = new BigNumber(eth);
  if (ethBN.isNaN()) {
    throw new Error(`Invalid ETH value: ${eth}`);
  }
  return ethBN.multipliedBy(WEI_PER_ETH);
}

export function tokenToDecimal(
  rawValue: string | number | BigNumber,
  decimals: number
): BigNumber {
  const valueBN = new BigNumber(rawValue);
  if (valueBN.isNaN()) {
    throw new Error(`Invalid token value: ${rawValue}`);
  }
  const divisor = new BigNumber(10).pow(decimals);
  return valueBN.dividedBy(divisor);
}

export function decimalToToken(
  value: string | number | BigNumber,
  decimals: number
): BigNumber {
  const valueBN = new BigNumber(value);
  if (valueBN.isNaN()) {
    throw new Error(`Invalid decimal value: ${value}`);
  }
  const multiplier = new BigNumber(10).pow(decimals);
  return valueBN.multipliedBy(multiplier);
}

export function calculateUsdValue(
  amount: BigNumber,
  priceUsd: number
): number {
  if (priceUsd <= 0) return 0;
  return amount.multipliedBy(priceUsd).toNumber();
}

export function formatUsd(value: number): string {
  if (value >= 1_000_000) {
    return `$${(value / 1_000_000).toFixed(2)}M`;
  }
  if (value >= 1_000) {
    return `$${(value / 1_000).toFixed(2)}K`;
  }
  return `$${value.toFixed(2)}`;
}

export const formatUsdCompact = formatUsd;

export function formatUsdFull(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatTokenAmount(amount: BigNumber, decimals = 4): string {
  if (amount.isZero()) return '0';

  if (amount.isGreaterThanOrEqualTo(1_000_000)) {
    return `${amount.dividedBy(1_000_000).toFixed(2)}M`;
  }
  if (amount.isGreaterThanOrEqualTo(1_000)) {
    return `${amount.dividedBy(1_000).toFixed(2)}K`;
  }
  return amount.toFixed(decimals);
}

export function parseNumericString(value: string): number {
  const parsed = parseInt(value, 10);
  if (isNaN(parsed)) {
    throw new Error(`Invalid numeric string: ${value}`);
  }
  return parsed;
}

export function timestampToDate(timestamp: number | string): Date {
  const ts = typeof timestamp === 'string' ? parseInt(timestamp, 10) : timestamp;
  return new Date(ts * 1000);
}

export function dateToTimestamp(date: Date): number {
  return Math.floor(date.getTime() / 1000);
}

export function daysAgoTimestamp(days: number): number {
  const now = Date.now();
  const daysMs = days * 24 * 60 * 60 * 1000;
  return Math.floor((now - daysMs) / 1000);
}

export function formatDate(date: Date): string {
  return date.toISOString().split('T')[0];
}

export function formatDateTime(date: Date): string {
  return date.toISOString().replace('T', ' ').split('.')[0];
}
