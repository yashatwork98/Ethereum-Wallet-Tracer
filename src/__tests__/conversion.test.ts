import { describe, it, expect } from 'vitest';
import BigNumber from 'bignumber.js';
import {
  weiToEth,
  ethToWei,
  tokenToDecimal,
  calculateUsdValue,
  formatUsd,
  formatUsdFull,
  daysAgoTimestamp,
  timestampToDate,
} from '../utils/conversion.js';

describe('weiToEth', () => {
  it('should convert wei to ETH', () => {
    const result = weiToEth('1000000000000000000');
    expect(result.toString()).toBe('1');
  });

  it('should handle string input', () => {
    const result = weiToEth('500000000000000000');
    expect(result.toString()).toBe('0.5');
  });

  it('should handle BigNumber input', () => {
    const input = new BigNumber('2500000000000000000');
    const result = weiToEth(input);
    expect(result.toString()).toBe('2.5');
  });

  it('should handle zero', () => {
    const result = weiToEth('0');
    expect(result.toString()).toBe('0');
  });

  it('should throw on invalid input', () => {
    expect(() => weiToEth('invalid')).toThrow();
  });
});

describe('ethToWei', () => {
  it('should convert ETH to wei', () => {
    const result = ethToWei('1');
    expect(result.toString()).toBe('1000000000000000000');
  });

  it('should handle decimal ETH', () => {
    const result = ethToWei('0.5');
    expect(result.toString()).toBe('500000000000000000');
  });
});

describe('tokenToDecimal', () => {
  it('should convert with 18 decimals', () => {
    const result = tokenToDecimal('1000000000000000000', 18);
    expect(result.toString()).toBe('1');
  });

  it('should convert with 6 decimals (USDT)', () => {
    const result = tokenToDecimal('1000000', 6);
    expect(result.toString()).toBe('1');
  });

  it('should convert with 8 decimals (WBTC)', () => {
    const result = tokenToDecimal('100000000', 8);
    expect(result.toString()).toBe('1');
  });
});

describe('calculateUsdValue', () => {
  it('should calculate USD value', () => {
    const amount = new BigNumber(2);
    const result = calculateUsdValue(amount, 3000);
    expect(result).toBe(6000);
  });

  it('should return 0 for zero price', () => {
    const amount = new BigNumber(10);
    const result = calculateUsdValue(amount, 0);
    expect(result).toBe(0);
  });

  it('should return 0 for negative price', () => {
    const amount = new BigNumber(10);
    const result = calculateUsdValue(amount, -100);
    expect(result).toBe(0);
  });
});

describe('formatUsd', () => {
  it('should format small values', () => {
    expect(formatUsd(500)).toBe('$500.00');
  });

  it('should format thousands with K suffix', () => {
    expect(formatUsd(5000)).toBe('$5.00K');
    expect(formatUsd(50000)).toBe('$50.00K');
  });

  it('should format millions with M suffix', () => {
    expect(formatUsd(5000000)).toBe('$5.00M');
    expect(formatUsd(12500000)).toBe('$12.50M');
  });
});

describe('formatUsdFull', () => {
  it('should format with currency symbol and commas', () => {
    expect(formatUsdFull(1234567.89)).toBe('$1,234,567.89');
  });

  it('should format small values', () => {
    expect(formatUsdFull(100)).toBe('$100.00');
  });
});

describe('daysAgoTimestamp', () => {
  it('should return timestamp from N days ago', () => {
    const now = Math.floor(Date.now() / 1000);
    const oneDayAgo = daysAgoTimestamp(1);
    const diff = now - oneDayAgo;
    // Should be approximately 86400 seconds (1 day)
    expect(diff).toBeGreaterThan(86300);
    expect(diff).toBeLessThan(86500);
  });
});

describe('timestampToDate', () => {
  it('should convert Unix timestamp to Date', () => {
    const timestamp = 1704067200; // 2024-01-01 00:00:00 UTC
    const date = timestampToDate(timestamp);
    expect(date.getUTCFullYear()).toBe(2024);
    expect(date.getUTCMonth()).toBe(0); // January
    expect(date.getUTCDate()).toBe(1);
  });

  it('should handle string timestamp', () => {
    const date = timestampToDate('1704067200');
    expect(date.getUTCFullYear()).toBe(2024);
  });
});
