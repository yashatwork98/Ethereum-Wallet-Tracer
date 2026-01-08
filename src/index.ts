#!/usr/bin/env node

import { createProgram } from './cli/index.js';
import { initLogger, getLogger } from './utils/logger.js';

async function main(): Promise<void> {
  initLogger({ level: 'info', pretty: true });
  const logger = getLogger();

  try {
    const program = createProgram();
    await program.parseAsync(process.argv);
  } catch (error) {
    logger.error({ error }, 'Fatal error');
    console.error('Fatal error:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

main();
