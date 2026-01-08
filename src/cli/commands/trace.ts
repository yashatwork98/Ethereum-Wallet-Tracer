import type { Command } from 'commander';
import { TraceConfigSchema, type TraceConfig } from '../../types/config.js';
import { ValidationError } from '../../utils/errors.js';
import { getLogger } from '../../utils/logger.js';
import { isValidAddress } from '../../utils/address.js';

export interface TraceOptions {
  address: string;
  days: string;
  hops: string;
  minUsd: string;
  output: string;
  resume: boolean;
  logLevel: string;
}

export function validateTraceOptions(options: TraceOptions): TraceConfig {
  const logger = getLogger();

  if (!options.address) {
    throw new ValidationError('Address is required', { field: 'address' });
  }

  if (!isValidAddress(options.address)) {
    throw new ValidationError(
      `Invalid Ethereum address: ${options.address}. Must be 0x followed by 40 hex characters.`,
      { field: 'address', value: options.address }
    );
  }

  const days = parseInt(options.days, 10);
  if (isNaN(days) || days < 1) {
    throw new ValidationError('Days must be a positive integer', {
      field: 'days',
      value: options.days,
    });
  }

  const hops = parseInt(options.hops, 10);
  if (isNaN(hops) || hops < 1 || hops > 10) {
    throw new ValidationError('Hops must be between 1 and 10', {
      field: 'hops',
      value: options.hops,
    });
  }

  const minUsd = parseFloat(options.minUsd);
  if (isNaN(minUsd) || minUsd < 0) {
    throw new ValidationError('Min USD must be a non-negative number', {
      field: 'minUsd',
      value: options.minUsd,
    });
  }

  const result = TraceConfigSchema.safeParse({
    address: options.address,
    days,
    hops,
    minUsd,
    outputDir: options.output,
    resume: options.resume,
    logLevel: options.logLevel,
  });

  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join(', ');
    throw new ValidationError(`Invalid configuration: ${errors}`);
  }

  logger.debug({ config: result.data }, 'Trace configuration validated');

  return result.data;
}

export function registerTraceCommand(program: Command): void {
  program
    .command('trace')
    .description('Trace value flows from an Ethereum address')
    .requiredOption(
      '--address <addr>',
      'Ethereum address to trace (required)'
    )
    .option('--days <number>', 'Time window in days', '30')
    .option('--hops <number>', 'Maximum connection depth', '2')
    .option('--min-usd <number>', 'Minimum USD threshold', '1000')
    .option('--output <dir>', 'Output directory', './output')
    .option('--resume', 'Resume from checkpoint if available', false)
    .option('--log-level <level>', 'Logging verbosity', 'info')
    .action(async (options: TraceOptions) => {
      const { handleTraceCommand } = await import('./trace-handler.js');
      await handleTraceCommand(options);
    });
}
