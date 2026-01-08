# Ethereum Wallet Tracer

A command-line tool for tracing Ethereum value flows from a seed address. It builds a graph of connected addresses by following ETH and ERC-20 token transfers, with configurable depth, time window, and minimum value thresholds.

## Features

- **BFS Graph Traversal**: Explores connected addresses breadth-first, prioritizing higher-value transactions
- **Multi-Asset Support**: Tracks both ETH and ERC-20 token transfers
- **USD Value Calculation**: Converts all amounts to USD for consistent threshold filtering
- **Wallet Characterization**: Heuristic-based classification of wallet types and risk indicators
- **Checkpoint System**: Saves progress during long traces, supports resumption on interruption
- **Graceful Shutdown**: Saves checkpoint on Ctrl+C (SIGINT) or SIGTERM for safe interruption
- **Rate Limiting**: Built-in token bucket rate limiter respects Etherscan API limits
- **Rich Output**: Generates JSON graph, Markdown reports, and interactive HTML visualization
- **Interactive Graph Visualization**: D3.js-powered force-directed graph with zoom, pan, and tooltips

## Installation

```bash
# Clone the repository
git clone <repo-url>
cd ethereum-wallet-tracer

# Install dependencies
npm install

# Build the project
npm run build
```

## Configuration

Create a `.env` file in the project root (copy from `.env.example`):

```bash
cp .env.example .env
```

Then edit `.env` with your API keys:

```env
# Required: Etherscan API Key
ETHERSCAN_API_KEY=your_etherscan_api_key_here

# Optional: CoinGecko API Key (Demo tier recommended for better rate limits)
COINGECKO_API_KEY=your_coingecko_api_key_here

# Optional: Logging level (debug, info, warn, error)
LOG_LEVEL=info

# Optional: Rate limit requests per second (default: 3 for Etherscan free tier)
RATE_LIMIT_RPS=3
```

### API Keys

- **Etherscan API Key** (Required): Get one free at [etherscan.io/apis](https://etherscan.io/apis)
- **CoinGecko API Key** (Optional): Get a demo key at [coingecko.com/api](https://www.coingecko.com/api). Demo keys start with `CG-`.

## Usage

### Basic Trace

```bash
# Using npm script
npm run trace -- --address 0xYourAddress

# Or run directly with tsx (development)
npm run dev -- trace --address 0xYourAddress
```

### CLI Options

| Option | Description | Default |
|--------|-------------|---------|
| `--address <addr>` | Ethereum address to trace (required) | - |
| `--days <number>` | Time window in days | 30 |
| `--hops <number>` | Maximum connection depth (1-10) | 2 |
| `--min-usd <number>` | Minimum USD threshold for transactions | 1000 |
| `--output <dir>` | Output directory | ./output |
| `--resume` | Resume from checkpoint if available | false |
| `--log-level <level>` | Logging verbosity (debug, info, warn, error) | info |

### Examples

```bash
# Trace an address for the last 7 days, 1 hop deep, minimum $5000 transactions
npm run trace -- --address 0x123...abc --days 7 --hops 1 --min-usd 5000

# Trace with 2 hops and lower threshold
npm run trace -- --address 0x123...abc --days 30 --hops 2 --min-usd 1000

# Resume a previously interrupted trace
npm run trace -- --address 0x123...abc --resume

# Verbose output for debugging
npm run trace -- --address 0x123...abc --log-level debug

# Custom output directory
npm run trace -- --address 0x123...abc --output ./my-reports
```

### Interrupting a Trace

You can safely interrupt a running trace with `Ctrl+C`. The tool will:
1. Catch the interrupt signal
2. Save current progress to a checkpoint file
3. Exit gracefully

To resume later, simply run the same command with `--resume`:

```bash
npm run trace -- --address 0x123...abc --resume
```

## Output

The tracer generates three files in the output directory:

### graph.json

Machine-readable graph structure containing nodes (addresses) and edges (transactions):

```json
{
  "nodes": [
    {
      "address": "0x123...",
      "is_contract": false,
      "label": "Binance Hot Wallet"
    }
  ],
  "edges": [
    {
      "from": "0x123...",
      "to": "0x456...",
      "tx_hash": "0xabc...",
      "timestamp": 1704067200,
      "block_number": 18900000,
      "asset": {
        "type": "ETH",
        "symbol": "ETH",
        "decimals": 18
      },
      "amount": "1000000000000000000",
      "usd_value": 3000.00
    }
  ],
  "metadata": {
    "seed_address": "0x123...",
    "trace_params": {
      "days": 30,
      "hops": 2,
      "min_usd": 1000
    },
    "generated_at": "2026-01-08T12:00:00.000Z"
  }
}
```

### summary.md

Human-readable Markdown report containing:

1. **Trace Parameters**: Configuration used for the trace
2. **Summary Statistics**: Total addresses, edges, inflow/outflow amounts
3. **Wallet Characterization**:
   - Classification (Exchange, DeFi User, Whale, Distributor, etc.)
   - Risk indicators (mixer interactions, high-value transactions, rapid movement)
   - Detailed analysis narrative
4. **Top 10 Inflow Sources**: Addresses that sent the most value
5. **Top 10 Outflow Destinations**: Addresses that received the most value
6. **Address Overview**: All addresses with inflow/outflow/net flow stats
7. **Top 10 Transactions**: Largest individual transactions with Etherscan links
8. **Limitations & Notes**: Data constraints and analysis caveats

### graph.html

Interactive visualization of the transaction graph using D3.js force-directed layout:

- **Force-Directed Layout**: Nodes automatically arrange based on connections
- **Color-Coded Nodes**:
  - Orange: Seed address (the traced wallet)
  - Blue: EOA (externally owned accounts/wallets)
  - Purple: Smart contracts
- **Edge Thickness**: Proportional to USD transaction value
- **Edge Colors**: Green for inflows, red for outflows from seed
- **Interactive Features**:
  - Drag nodes to reposition
  - Zoom and pan with mouse wheel/trackpad
  - Hover over nodes to see inflow/outflow totals
  - Hover over edges to see transaction details
  - Click nodes to open in Etherscan
  - "Reset Zoom" and "Center on Seed" buttons

To view, open `graph.html` in any modern web browser. No server required - works offline.

## Wallet Characterization

The tool automatically classifies wallets based on transaction patterns:

| Type | Description |
|------|-------------|
| **Exchange** | Frequent interactions with known exchange addresses |
| **DeFi User** | Interacts with Uniswap, AAVE, Compound, etc. |
| **Whale** | Large transaction sizes, few counterparties |
| **High-Volume Trader** | Many transactions, many counterparties |
| **Distributor** | Few large inflows, many small outflows |
| **Collector** | Many small inflows, few large outflows |
| **Privacy User** | Interactions with mixing services (flagged as risk) |
| **Bridge User** | Uses cross-chain bridge contracts |

### Risk Indicators

The tool flags potential risk indicators:
- **Mixer Interaction**: Transactions with Tornado Cash or similar services
- **High-Value Transactions**: Individual transactions over $1M
- **Rapid Movement**: Multiple high-value transactions within minutes

## Known Addresses

The tracer recognizes and labels common addresses:

### Exchanges
- Binance Hot Wallets
- Coinbase Hot Wallets
- Kraken Hot Wallets

### DeFi Protocols
- Uniswap V2/V3 Routers
- SushiSwap Router
- AAVE V2/V3 Lending Pools
- Compound Comptroller

### Bridges
- Polygon Bridge
- Optimism Gateway
- Arbitrum Gateway

### Privacy Tools (Risk Flagged)
- Tornado Cash contracts

## Architecture

```
src/
├── cli/           # Command-line interface (Commander.js)
│   ├── index.ts              # CLI entry point
│   └── commands/
│       ├── trace.ts          # Trace command definition
│       └── trace-handler.ts  # Trace execution logic
├── core/          # Tracer engine & algorithms
│   ├── tracer-engine.ts      # Main BFS traversal
│   ├── priority-queue.ts     # Max-heap for value-based ordering
│   └── transaction-processor.ts
├── api/           # API clients & rate limiting
│   ├── etherscan.ts          # Etherscan V2 API
│   ├── coingecko.ts          # CoinGecko price API
│   ├── http-client.ts        # Axios wrapper with retry
│   └── rate-limiter.ts       # Token bucket implementation
├── services/      # Business logic services
│   ├── price.ts              # Combined price service
│   ├── checkpoint.ts         # Save/resume state
│   ├── shutdown.ts           # Graceful shutdown handling
│   └── cache.ts              # TTL-based caching
├── output/        # Report generators
│   ├── markdown-reporter.ts  # Markdown summary generator
│   ├── html-visualizer.ts    # D3.js graph visualization
│   └── wallet-characterizer.ts # Wallet classification
├── utils/         # Shared utilities
│   ├── logger.ts             # Pino structured logging
│   ├── address.ts            # Address validation & labeling
│   ├── conversion.ts         # Wei/token/USD conversions
│   └── errors.ts             # Custom error classes
└── types/         # TypeScript type definitions
    ├── api.ts                # API response schemas (Zod)
    ├── config.ts             # Configuration types
    ├── graph.ts              # Graph structure types
    └── checkpoint.ts         # Checkpoint schema
```

## Limitations

- **10k Transaction Limit**: Etherscan API limits results to 10,000 transactions per address. Highly active addresses may have truncated history.
- **Rate Limits**: Free Etherscan tier allows ~5 requests/second. The tool automatically handles rate limiting.
- **Token Prices**: Some obscure tokens may not have price data from CoinGecko. These transfers are logged but excluded from USD calculations.
- **Historical Prices**: Currently uses current token prices, not historical prices at transaction time.
- **Internal Transactions**: Contract internal calls are not tracked, only direct ETH transfers.
- **NFTs**: ERC-721 and ERC-1155 token transfers are not tracked.

## Development

```bash
# Run in development mode (with tsx)
npm run dev -- trace --address 0x123...

# Build TypeScript to JavaScript
npm run build

# Run compiled version
npm start -- trace --address 0x123...

# Run tests
npm test

# Run tests in watch mode
npm run test:watch

# Clean build artifacts
npm run clean
```

## Testing

The project uses Vitest for testing:

```bash
# Run all tests
npm test

# Run tests with coverage
npm test -- --coverage

# Run specific test file
npm test -- src/__tests__/priority-queue.test.ts
```

Current test coverage includes:
- Unit tests for priority queue
- Unit tests for address validation and labeling
- Unit tests for Wei/ETH/USD conversions

## Troubleshooting

### "ETHERSCAN_API_KEY is required"
Make sure you have created a `.env` file with your Etherscan API key.

### "Rate limit reached"
The tool automatically handles rate limiting, but if you see persistent issues:
- Reduce `RATE_LIMIT_RPS` in your `.env` file
- Use a paid Etherscan API plan for higher limits

### "Failed to fetch ETH price"
- Check your internet connection
- If using CoinGecko API key, verify it's valid
- The tool will fall back to Etherscan's price endpoint

### Trace taking too long
- Reduce `--hops` to limit traversal depth
- Increase `--min-usd` to filter out small transactions
- Reduce `--days` to narrow the time window

### Checkpoint not found when resuming
- Checkpoints are address-specific: `checkpoint-0x1234abcd.json`
- Make sure you're using the same output directory
- Checkpoints are deleted after successful completion

## License

MIT
