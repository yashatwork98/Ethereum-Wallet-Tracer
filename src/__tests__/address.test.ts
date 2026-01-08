import { describe, it, expect } from 'vitest';
import {
  isValidAddress,
  normalizeAddress,
  shortenAddress,
  getAddressLabel,
} from '../utils/address.js';

describe('isValidAddress', () => {
  it('should validate correct addresses', () => {
    expect(isValidAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f6dC20')).toBe(true);
    expect(isValidAddress('0x0000000000000000000000000000000000000000')).toBe(true);
  });

  it('should reject invalid addresses', () => {
    expect(isValidAddress('')).toBe(false);
    expect(isValidAddress('0x123')).toBe(false);
    expect(isValidAddress('not an address')).toBe(false);
    expect(isValidAddress('742d35Cc6634C0532925a3b844Bc9e7595f6dC20')).toBe(false); // no 0x
  });

  it('should handle null/undefined', () => {
    expect(isValidAddress(null as any)).toBe(false);
    expect(isValidAddress(undefined as any)).toBe(false);
  });
});

describe('normalizeAddress', () => {
  it('should lowercase address', () => {
    const result = normalizeAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f6dC20');
    expect(result).toBe('0x742d35cc6634c0532925a3b844bc9e7595f6dc20');
  });

  it('should handle already lowercase', () => {
    const result = normalizeAddress('0x742d35cc6634c0532925a3b844bc9e7595f6dc20');
    expect(result).toBe('0x742d35cc6634c0532925a3b844bc9e7595f6dc20');
  });
});

describe('shortenAddress', () => {
  it('should shorten address with default parameters', () => {
    const result = shortenAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f6dC20');
    expect(result).toBe('0x742d...dc20'); // lowercase due to normalization
  });

  it('should handle custom parameters', () => {
    const result = shortenAddress('0x742d35Cc6634C0532925a3b844Bc9e7595f6dC20', 6);
    expect(result).toBe('0x742d35...f6dc20'); // lowercase due to normalization
  });
});

describe('getAddressLabel', () => {
  it('should return label for known addresses', () => {
    // Binance hot wallet
    expect(getAddressLabel('0x28c6c06298d514db089934071355e5743bf21d60')).toBe('Binance Hot Wallet');
  });

  it('should return undefined for unknown addresses', () => {
    expect(getAddressLabel('0x742d35Cc6634C0532925a3b844Bc9e7595f6dC20')).toBeUndefined();
  });

  it('should handle case insensitive lookup', () => {
    const lower = getAddressLabel('0x28c6c06298d514db089934071355e5743bf21d60');
    const upper = getAddressLabel('0x28C6C06298D514DB089934071355E5743BF21D60');
    expect(lower).toBe(upper);
  });
});
