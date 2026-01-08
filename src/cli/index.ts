import { Command } from 'commander';
import { registerTraceCommand } from './commands/trace.js';

export function createProgram(): Command {
  const program = new Command();

  program
    .name('ethereum-wallet-tracer')
    .description(
      'CLI tool for tracing Ethereum value flows from a seed address'
    )
    .version('1.0.0');

  registerTraceCommand(program);

  program
    .command('version')
    .description('Show version information')
    .action(() => {
      console.log('Ethereum Wallet Tracer v1.0.0');
      console.log('Node.js', process.version);
    });

  return program;
}
