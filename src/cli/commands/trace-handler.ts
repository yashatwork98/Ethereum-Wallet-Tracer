import { existsSync, mkdirSync } from 'fs';
import { writeFile } from 'fs/promises';
import { join } from 'path';
import { validateTraceOptions, type TraceOptions } from './trace.js';
import { loadEnvConfig, validateApiKeys, getEnvConfig } from '../../config/index.js';
import { initLogger, getLogger } from '../../utils/logger.js';
import { isAppError } from '../../utils/errors.js';
import { EtherscanClient } from '../../api/etherscan.js';
import { PriceService } from '../../services/price.js';
import { CheckpointManager } from '../../services/checkpoint.js';
import { getShutdownManager } from '../../services/shutdown.js';
import { TracerEngine } from '../../core/tracer-engine.js';
import { MarkdownReporter } from '../../output/markdown-reporter.js';
import { HtmlVisualizer } from '../../output/html-visualizer.js';
import { formatUsdFull } from '../../utils/conversion.js';
import type { LogLevel } from '../../types/config.js';

export async function handleTraceCommand(options: TraceOptions): Promise<void> {
  initLogger({
    level: options.logLevel as LogLevel,
    pretty: true,
  });

  const logger = getLogger();

  try {
    logger.info('Starting Ethereum Wallet Tracer...');

    loadEnvConfig();
    validateApiKeys();

    const config = validateTraceOptions(options);
    const envConfig = getEnvConfig();

    logger.info(
      {
        address: config.address,
        days: config.days,
        hops: config.hops,
        minUsd: config.minUsd,
        outputDir: config.outputDir,
      },
      'Trace configuration loaded'
    );

    if (!existsSync(config.outputDir)) {
      mkdirSync(config.outputDir, { recursive: true });
    }

    const etherscan = new EtherscanClient(
      envConfig.ETHERSCAN_API_KEY,
      envConfig.RATE_LIMIT_RPS
    );
    const priceService = new PriceService(etherscan, envConfig.COINGECKO_API_KEY);
    const checkpointManager = new CheckpointManager(config.outputDir, config.address);

    if (checkpointManager.exists() && !config.resume) {
      console.log(`\n📁 Checkpoint found at: ${checkpointManager.getPath()}`);
      console.log('   Use --resume to continue from checkpoint\n');
    }

    const engine = new TracerEngine({
      etherscan,
      priceService,
      traceConfig: config,
      checkpointManager,
      resumeFromCheckpoint: config.resume,
    });

    const shutdownManager = getShutdownManager();
    const cleanupHandler = () => {
      logger.info('Saving checkpoint before shutdown...');
      console.log('\nSaving checkpoint before shutdown...');
      engine.saveCheckpointOnShutdown();
      console.log(`Checkpoint saved to: ${checkpointManager.getPath()}`);
      console.log('You can resume with --resume flag.\n');
    };
    shutdownManager.registerCleanupHandler(cleanupHandler);

    let graph;
    let stats;

    try {
      const result = await engine.execute();
      graph = result.graph;
      stats = result.stats;
    } finally {
      shutdownManager.unregisterCleanupHandler(cleanupHandler);
    }

    const graphPath = join(config.outputDir, 'graph.json');
    await writeFile(graphPath, JSON.stringify(graph, null, 2));
    console.log(`\n📄 Graph saved to: ${graphPath}`);

    const reporter = new MarkdownReporter();
    const markdownReport = reporter.generateReport(graph, stats);
    const summaryPath = join(config.outputDir, 'summary.md');
    await writeFile(summaryPath, markdownReport);
    console.log(`📝 Summary saved to: ${summaryPath}`);

    const htmlVisualizer = new HtmlVisualizer();
    const htmlContent = htmlVisualizer.generateHtml(graph);
    const htmlPath = join(config.outputDir, 'graph.html');
    await writeFile(htmlPath, htmlContent);
    console.log(`🌐 HTML visualization saved to: ${htmlPath}`);

    console.log('\n📊 Trace Summary:');
    console.log(`   Addresses Explored: ${stats.totalAddresses}`);
    console.log(`   Total Edges: ${stats.totalEdges}`);
    console.log(`   Total Inflow: ${formatUsdFull(stats.totalInflowUsd)}`);
    console.log(`   Total Outflow: ${formatUsdFull(stats.totalOutflowUsd)}`);
    console.log(`   API Calls Made: ${stats.apiCallsMade}`);
    console.log(`   Duration: ${((stats.endTime! - stats.startTime) / 1000).toFixed(1)}s`);

    console.log('\n✅ Trace completed successfully!\n');

  } catch (error) {
    if (isAppError(error)) {
      logger.error({ error: error.toJSON() }, error.message);
      console.error(`\n❌ Error: ${error.message}`);
      if ('details' in error && error.details) {
        console.error('   Details:', JSON.stringify(error.details, null, 2));
      }
    } else if (error instanceof Error) {
      logger.error({ error: error.message, stack: error.stack }, 'Unexpected error');
      console.error(`\n❌ Unexpected error: ${error.message}`);
    } else {
      logger.error({ error: String(error) }, 'Unknown error');
      console.error(`\n❌ Unknown error: ${error}`);
    }
    process.exit(1);
  }
}
