import { Redis } from 'ioredis';

/** Fails a command after this long: the request falls back on the database. */
export const API_VALKEY_COMMAND_TIMEOUT_MS = 100;

/**
 * Valkey connection of the API: a command fails at once while Valkey is down
 * (no offline queue, no retry) or after 100 ms, instead of holding the HTTP
 * request. The connection itself keeps reconnecting in the background.
 * The worker keeps its own connection, patient by design.
 */
export function connectApiValkey(
  url: string,
  logger: {
    warn(details: object, message: string): void;
    info(details: object, message: string): void;
  },
): Redis {
  const redis = new Redis(url, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    commandTimeout: API_VALKEY_COMMAND_TIMEOUT_MS,
    connectTimeout: 2_000,
  });
  // One log per outage, not one per reconnection attempt.
  let down = false;
  redis.on('error', (error: Error & { code?: string }) => {
    if (down) return;
    down = true;
    logger.warn(
      {
        event: 'valkey.unavailable',
        // ioredis may close the connection with an empty message: the code says why.
        code: error.code ?? null,
        message: error.message || 'connection lost',
      },
      'Valkey unreachable',
    );
  });
  redis.on('ready', () => {
    if (!down) return;
    down = false;
    logger.info({ event: 'valkey.available' }, 'Valkey reachable again');
  });
  return redis;
}
