import { config as dotenvConfig } from 'dotenv';
import { EnvConfigSchema, type EnvConfig } from '../types/config.js';
import { ConfigurationError } from '../utils/errors.js';
import { getLogger } from '../utils/logger.js';

let envConfig: EnvConfig | null = null;

export function loadEnvConfig(): EnvConfig {
  if (envConfig) {
    return envConfig;
  }

  dotenvConfig();

  const result = EnvConfigSchema.safeParse(process.env);

  if (!result.success) {
    const errors = result.error.errors
      .map((e) => `${e.path.join('.')}: ${e.message}`)
      .join(', ');
    throw new ConfigurationError(`Invalid environment configuration: ${errors}`);
  }

  envConfig = result.data;
  return envConfig;
}

export function getEnvConfig(): EnvConfig {
  if (!envConfig) {
    return loadEnvConfig();
  }
  return envConfig;
}

export function validateApiKeys(): void {
  const config = getEnvConfig();
  const logger = getLogger();

  if (!config.ETHERSCAN_API_KEY) {
    throw new ConfigurationError(
      'ETHERSCAN_API_KEY is required. Get one at https://etherscan.io/apis'
    );
  }

  if (!config.COINGECKO_API_KEY) {
    logger.warn(
      'COINGECKO_API_KEY not set. Using public API with lower rate limits.'
    );
  }
}

export { type EnvConfig };
