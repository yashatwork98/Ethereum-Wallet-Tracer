import { pino, type Logger } from 'pino';
import type { LogLevel } from '../types/config.js';

let globalLogger: Logger | null = null;

export interface LoggerOptions {
  level: LogLevel;
  pretty?: boolean;
}

export function createLogger(options: LoggerOptions): Logger {
  const { level, pretty = process.env.NODE_ENV !== 'production' } = options;

  if (pretty) {
    return pino({
      level,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          ignore: 'pid,hostname',
          translateTime: 'SYS:standard',
        },
      },
    });
  }

  return pino({
    level,
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: {
      level: (label: string) => ({ level: label.toUpperCase() }),
    },
    redact: {
      paths: ['apiKey', 'ETHERSCAN_API_KEY', 'COINGECKO_API_KEY', 'token', 'password'],
      remove: true,
    },
  });
}

export function initLogger(options: LoggerOptions): Logger {
  globalLogger = createLogger(options);
  return globalLogger;
}

export function getLogger(): Logger {
  if (!globalLogger) {
    globalLogger = createLogger({ level: 'info', pretty: true });
  }
  return globalLogger;
}

export function createChildLogger(bindings: Record<string, unknown>): Logger {
  return getLogger().child(bindings);
}

export type { Logger };
