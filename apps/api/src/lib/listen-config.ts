import { z } from 'zod';

export interface ListenConfig {
  host: string;
  port: number;
}

/** Loopback only: the API stays invisible on the local network until auth ships (CAP-30). */
export const DEFAULT_API_HOST = '127.0.0.1';
export const DEFAULT_API_PORT = 3000;

/** Empty variables (`KEY=` in .env) count as unset. */
const unsetIfEmpty = (value: unknown) => (value === '' ? undefined : value);

const PORT_MESSAGE = 'must be an integer from 1 to 65535';
const HOST_MESSAGE = 'must be an IPv4 or IPv6 address, or localhost';

const schema = z.object({
  // Digits only: z.coerce.number() would accept "", " 3000 ", "0x10" or "1e3".
  API_PORT: z.preprocess(
    unsetIfEmpty,
    z
      .string()
      .regex(/^[0-9]+$/, PORT_MESSAGE)
      .transform(Number)
      .pipe(z.int(PORT_MESSAGE).min(1, PORT_MESSAGE).max(65_535, PORT_MESSAGE))
      .optional(),
  ),
  // 0.0.0.0 or :: expose the API on every network interface.
  API_HOST: z.preprocess(
    unsetIfEmpty,
    z.union([z.ipv4(), z.ipv6(), z.literal('localhost')], HOST_MESSAGE).optional(),
  ),
});

/** Where the API listens: API_HOST and API_PORT. PORT and HOST are never read. */
export function loadListenConfig(
  env: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): ListenConfig {
  const result = schema.safeParse(env);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const name = String(issue.path[0] ?? '?');
        return `${name} ${issue.message} (got ${JSON.stringify(env[name])})`;
      })
      .join('; ');
    throw new Error(`Invalid API listen configuration: ${details}`);
  }
  return {
    host: result.data.API_HOST ?? DEFAULT_API_HOST,
    port: result.data.API_PORT ?? DEFAULT_API_PORT,
  };
}
