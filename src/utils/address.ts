const ETH_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const TX_HASH_REGEX = /^0x[a-fA-F0-9]{64}$/;

export function isValidAddress(address: string): boolean {
  return ETH_ADDRESS_REGEX.test(address);
}

export function isValidTxHash(hash: string): boolean {
  return TX_HASH_REGEX.test(hash);
}

export function normalizeAddress(address: string): string {
  if (!isValidAddress(address)) {
    throw new Error(`Invalid Ethereum address: ${address}`);
  }
  return address.toLowerCase();
}

export function shortenAddress(address: string, chars = 4): string {
  if (!address) return '';
  const normalized = address.toLowerCase();
  return `${normalized.slice(0, chars + 2)}...${normalized.slice(-chars)}`;
}

export function shortenTxHash(hash: string, chars = 6): string {
  if (!hash) return '';
  return `${hash.slice(0, chars + 2)}...${hash.slice(-chars)}`;
}

export function areAddressesEqual(a: string, b: string): boolean {
  if (!a || !b) return false;
  return a.toLowerCase() === b.toLowerCase();
}

const KNOWN_ADDRESSES: Record<string, string> = {
  '0x0000000000000000000000000000000000000000': 'Null Address',
  '0x000000000000000000000000000000000000dead': 'Burn Address',
  // Major Exchanges
  '0x28c6c06298d514db089934071355e5743bf21d60': 'Binance Hot Wallet',
  '0x21a31ee1afc51d94c2efccaa2092ad1028285549': 'Binance Hot Wallet 2',
  '0xdfd5293d8e347dfe59e90efd55b2956a1343963d': 'Binance Hot Wallet 3',
  '0x56eddb7aa87536c09ccc2793473599fd21a8b17f': 'Binance Hot Wallet 4',
  '0xa9d1e08c7793af67e9d92fe308d5697fb81d3e43': 'Coinbase Hot Wallet',
  '0x71660c4005ba85c37ccec55d0c4493e66fe775d3': 'Coinbase Hot Wallet 2',
  '0x503828976d22510aad0201ac7ec88293211d23da': 'Coinbase Hot Wallet 3',
  '0xeb2629a2734e272bcc07bda959863f316f4bd4cf': 'Kraken Hot Wallet',
  '0x267be1c1d684f78cb4f6a176c4911b741e4ffdc0': 'Kraken Hot Wallet 2',
  // DeFi Protocols
  '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': 'Uniswap V2 Router',
  '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
  '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap Universal Router',
  '0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f': 'SushiSwap Router',
  '0x7d2768de32b0b80b7a3454c06bdac94a69ddc7a9': 'Aave V2 Lending Pool',
  '0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2': 'Aave V3 Pool',
  '0x3d9819210a31b4961b30ef54be2aed79b9c9cd3b': 'Compound Comptroller',
  // Mixers/Privacy (Risk Indicators)
  '0xd90e2f925da726b50c4ed8d0fb90ad053324f31b': 'Tornado Cash Router',
  '0x722122df12d4e14e13ac3b6895a86e84145b6967': 'Tornado Cash 0.1 ETH',
  '0xdd4c48c0b24039969fc16d1cdf626eab821d3384': 'Tornado Cash 1 ETH',
  '0x910cbd523d972eb0a6f4cae4618ad62622b39dbf': 'Tornado Cash 10 ETH',
  '0xa160cdab225685da1d56aa342ad8841c3b53f291': 'Tornado Cash 100 ETH',
  // Bridges
  '0x40ec5b33f54e0e8a33a975908c5ba1c14e5bbbdf': 'Polygon Bridge',
  '0xa0c68c638235ee32657e8f720a23cec1bfc77c77': 'Polygon Bridge 2',
  '0x99c9fc46f92e8a1c0dec1b1747d010903e884be1': 'Optimism Gateway',
  '0x4dbd4fc535ac27206064b68ffcf827b0a60bab3f': 'Arbitrum Gateway',
};

export function getAddressLabel(address: string): string | undefined {
  return KNOWN_ADDRESSES[address.toLowerCase()];
}

export function isKnownAddress(address: string): boolean {
  return address.toLowerCase() in KNOWN_ADDRESSES;
}

export function isMixerAddress(address: string): boolean {
  const label = getAddressLabel(address);
  return label?.toLowerCase().includes('tornado') ?? false;
}

export function isExchangeAddress(address: string): boolean {
  const label = getAddressLabel(address);
  if (!label) return false;
  const lowerLabel = label.toLowerCase();
  return (
    lowerLabel.includes('binance') ||
    lowerLabel.includes('coinbase') ||
    lowerLabel.includes('kraken')
  );
}

export function isDeFiAddress(address: string): boolean {
  const label = getAddressLabel(address);
  if (!label) return false;
  const lowerLabel = label.toLowerCase();
  return (
    lowerLabel.includes('uniswap') ||
    lowerLabel.includes('sushiswap') ||
    lowerLabel.includes('aave') ||
    lowerLabel.includes('compound')
  );
}
