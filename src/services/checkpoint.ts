import { existsSync, unlinkSync, renameSync, writeFileSync, readFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { getLogger } from '../utils/logger.js';
import {
  CheckpointSchema,
  CHECKPOINT_VERSION,
  type Checkpoint,
} from '../types/checkpoint.js';

const DEFAULT_CHECKPOINT_FILE = 'checkpoint.json';

export class CheckpointManager {
  private checkpointPath: string;
  private logger = getLogger();

  constructor(outputDir: string, seedAddress?: string) {
    const filename = seedAddress
      ? `checkpoint-${seedAddress.slice(0, 10)}.json`
      : DEFAULT_CHECKPOINT_FILE;
    this.checkpointPath = join(outputDir, filename);
  }

  exists(): boolean {
    return existsSync(this.checkpointPath);
  }

  save(checkpoint: Checkpoint): void {
    try {
      const dir = dirname(this.checkpointPath);
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }

      const data = JSON.stringify(checkpoint, null, 2);
      const tempPath = `${this.checkpointPath}.tmp`;

      writeFileSync(tempPath, data, 'utf-8');
      renameSync(tempPath, this.checkpointPath);

      this.logger.debug(
        {
          path: this.checkpointPath,
          visitedCount: checkpoint.visitedAddresses.length,
          edgeCount: checkpoint.collectedEdges.length,
        },
        'Checkpoint saved'
      );
    } catch (error) {
      this.logger.error({ error, path: this.checkpointPath }, 'Failed to save checkpoint');
      throw error;
    }
  }

  load(): Checkpoint | null {
    if (!this.exists()) {
      return null;
    }

    try {
      const data = readFileSync(this.checkpointPath, 'utf-8');
      const json = JSON.parse(data);

      const result = CheckpointSchema.safeParse(json);
      if (!result.success) {
        this.logger.warn(
          { errors: result.error.errors, path: this.checkpointPath },
          'Invalid checkpoint format'
        );
        return null;
      }

      if (result.data.version !== CHECKPOINT_VERSION) {
        this.logger.warn(
          {
            fileVersion: result.data.version,
            currentVersion: CHECKPOINT_VERSION,
          },
          'Checkpoint version mismatch'
        );
        return null;
      }

      this.logger.info(
        {
          seedAddress: result.data.seedAddress,
          visitedCount: result.data.visitedAddresses.length,
          edgeCount: result.data.collectedEdges.length,
          lastUpdated: result.data.lastUpdated,
        },
        'Checkpoint loaded'
      );

      return result.data;
    } catch (error) {
      this.logger.error({ error, path: this.checkpointPath }, 'Failed to load checkpoint');
      return null;
    }
  }

  delete(): void {
    try {
      if (this.exists()) {
        unlinkSync(this.checkpointPath);
        this.logger.debug({ path: this.checkpointPath }, 'Checkpoint deleted');
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn({ error, path: this.checkpointPath }, 'Failed to delete checkpoint');
      }
    }
  }

  getPath(): string {
    return this.checkpointPath;
  }
}
