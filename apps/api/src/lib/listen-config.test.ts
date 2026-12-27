import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadListenConfig } from './listen-config.js';

describe('loadListenConfig', () => {
  it('listens on loopback port 3000 by default', () => {
    expect(loadListenConfig({})).toEqual({ host: '127.0.0.1', port: 3000 });
  });

  it('treats empty variables as unset', () => {
    expect(loadListenConfig({ API_HOST: '', API_PORT: '' })).toEqual({
      host: '127.0.0.1',
      port: 3000,
    });
  });

  it('never reads PORT nor HOST', () => {
    expect(loadListenConfig({ HOST: '0.0.0.0', PORT: '8080' })).toEqual({
      host: '127.0.0.1',
      port: 3000,
    });
  });

  it.each([
    [
      { API_HOST: '0.0.0.0', API_PORT: '8080' },
      { host: '0.0.0.0', port: 8080 },
    ],
    [{ API_HOST: '::' }, { host: '::', port: 3000 }],
    [{ API_HOST: '::1' }, { host: '::1', port: 3000 }],
    [{ API_HOST: 'localhost' }, { host: 'localhost', port: 3000 }],
    [{ API_HOST: '192.168.1.20' }, { host: '192.168.1.20', port: 3000 }],
    [{ API_PORT: '1' }, { host: '127.0.0.1', port: 1 }],
    [{ API_PORT: '65535' }, { host: '127.0.0.1', port: 65535 }],
  ])('accepts %j', (env, expected) => {
    expect(loadListenConfig(env)).toEqual(expected);
  });

  it.each(['abc', '0', '65536', '3000.5', ' 3000', '3000 ', '0x10', '1e3', '-1', '+80'])(
    'refuses API_PORT=%j',
    (value) => {
      expect(() => loadListenConfig({ API_PORT: value })).toThrow(
        `Invalid API listen configuration: API_PORT must be an integer from 1 to 65535 (got ${JSON.stringify(value)})`,
      );
    },
  );

  it.each(['abc', '999.1.1.1', '127.0.0', ' 127.0.0.1', 'example.com', '0.0.0.0:3000'])(
    'refuses API_HOST=%j',
    (value) => {
      expect(() => loadListenConfig({ API_HOST: value })).toThrow(
        `Invalid API listen configuration: API_HOST must be an IPv4 or IPv6 address, or localhost (got ${JSON.stringify(value)})`,
      );
    },
  );

  it('reports both variables at once', () => {
    expect(() => loadListenConfig({ API_HOST: 'abc', API_PORT: 'abc' })).toThrow(
      /API_PORT must be .*; API_HOST must be /,
    );
  });
});

const SERVER = fileURLToPath(new URL('../server.ts', import.meta.url));
const TIMEOUT_MS = 15_000;

/** Runs server.ts with only the given variables (no .env), killed after TIMEOUT_MS whatever happens. */
function runServer(env: Record<string, string>) {
  return new Promise<{ code: number | null; stderr: string; timedOut: boolean }>((resolve) => {
    const child = spawn(process.execPath, ['--import', 'tsx', SERVER], {
      env: { PATH: process.env.PATH ?? '', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stderr = '';
    let timedOut = false;
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()));
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, TIMEOUT_MS);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stderr, timedOut });
    });
  });
}

describe('server.ts', () => {
  it(
    'refuses to start on an invalid API_PORT, before connecting to anything',
    async () => {
      // No DATABASE_URL: had the server gone further, it would complain about it instead.
      const result = await runServer({ API_PORT: 'abc' });
      expect(result.timedOut).toBe(false);
      expect(result.code).toBe(1);
      expect(result.stderr.trim()).toBe(
        'Invalid API listen configuration: API_PORT must be an integer from 1 to 65535 (got "abc")',
      );
    },
    TIMEOUT_MS + 5_000,
  );
});
