import { z } from 'zod';

export const LogLevelSchema = z.enum(['debug', 'info', 'warn', 'error']);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const TraceConfigSchema = z.object({
  address: z
    .string()
    .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid Ethereum address')
    .transform((addr) => addr.toLowerCase()),
  days: z.number().int().positive().default(30),
  hops: z.number().int().min(1).max(10).default(2),
  minUsd: z.number().positive().default(1000),
  outputDir: z.string().default('./output'),
  resume: z.boolean().default(false),
  logLevel: LogLevelSchema.default('info'),
});

export type TraceConfig = z.infer<typeof TraceConfigSchema>;

export const EnvConfigSchema = z.object({
  ETHERSCAN_API_KEY: z.string().min(1, 'ETHERSCAN_API_KEY is required'),
  COINGECKO_API_KEY: z.string().optional(),
  LOG_LEVEL: LogLevelSchema.optional().default('info'),
  RATE_LIMIT_RPS: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 3))
    .pipe(z.number().int().positive()),
  OUTPUT_DIR: z.string().optional().default('./output'),
});

export type EnvConfig = z.infer<typeof EnvConfigSchema>;

export interface AppConfig {
  trace: TraceConfig;
  env: EnvConfig;
}
