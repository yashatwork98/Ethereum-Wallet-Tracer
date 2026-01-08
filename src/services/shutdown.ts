import { getLogger } from '../utils/logger.js';

type CleanupHandler = () => void | Promise<void>;

export class ShutdownManager {
  private static instance: ShutdownManager | null = null;
  private handlers: CleanupHandler[] = [];
  private shuttingDown = false;
  private log = getLogger();
  private timeout = 10_000;

  private constructor() {
    this.bindSignals();
  }

  static getInstance(): ShutdownManager {
    if (!ShutdownManager.instance) {
      ShutdownManager.instance = new ShutdownManager();
    }
    return ShutdownManager.instance;
  }

  static reset(): void {
    if (ShutdownManager.instance) {
      ShutdownManager.instance.handlers = [];
      ShutdownManager.instance.shuttingDown = false;
    }
    ShutdownManager.instance = null;
  }

  registerCleanupHandler(handler: CleanupHandler): void {
    this.handlers.push(handler);
  }

  unregisterCleanupHandler(handler: CleanupHandler): void {
    const idx = this.handlers.indexOf(handler);
    if (idx > -1) this.handlers.splice(idx, 1);
  }

  setForceExitTimeout(ms: number): void {
    this.timeout = ms;
  }

  isInShutdown(): boolean {
    return this.shuttingDown;
  }

  private bindSignals(): void {
    const onSignal = (sig: string) => {
      this.log.info({ signal: sig }, 'Shutdown signal received');
      console.log(`\n\nReceived ${sig}. Saving checkpoint...`);
      this.shutdown(sig);
    };

    process.on('SIGINT', () => onSignal('SIGINT'));
    process.on('SIGTERM', () => onSignal('SIGTERM'));

    process.on('uncaughtException', (err) => {
      this.log.error({ error: err.message, stack: err.stack }, 'Uncaught exception');
      console.error('\nUncaught exception:', err.message);
      this.shutdown('uncaughtException', 1);
    });

    process.on('unhandledRejection', (reason) => {
      this.log.error({ reason }, 'Unhandled rejection');
      console.error('\nUnhandled rejection:', reason);
      this.shutdown('unhandledRejection', 1);
    });
  }

  private async shutdown(signal: string, code = 0): Promise<void> {
    if (this.shuttingDown) {
      console.log('Forcing exit...');
      process.exit(code);
      return;
    }

    this.shuttingDown = true;

    const timer = setTimeout(() => {
      console.error('\nCleanup timeout. Forcing exit...');
      process.exit(code || 1);
    }, this.timeout);

    try {
      await this.runHandlers();
      clearTimeout(timer);
      this.log.info({ signal, code }, 'Shutdown complete');
      console.log('Shutdown complete.');
      process.exit(code);
    } catch (err) {
      clearTimeout(timer);
      this.log.error({ err }, 'Cleanup error');
      console.error('Cleanup error:', err);
      process.exit(code || 1);
    }
  }

  private async runHandlers(): Promise<void> {
    const reversed = [...this.handlers].reverse();
    for (const fn of reversed) {
      try {
        await fn();
      } catch (e) {
        this.log.error({ e }, 'Handler failed');
      }
    }
  }
}

export function getShutdownManager(): ShutdownManager {
  return ShutdownManager.getInstance();
}
