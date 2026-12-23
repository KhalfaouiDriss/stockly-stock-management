import dotenv from 'dotenv';
import { supabaseRootCA } from './supabase-ca.js';
import { fileURLToPath } from 'node:url';
import type { PoolConfig } from 'pg';
dotenv.config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
export const localDatabaseUrl = 'postgresql://stockly:stockly_local@127.0.0.1:5433/stockly';
export function connectionConfig(
  env: NodeJS.ProcessEnv = process.env,
  migration = false,
): PoolConfig {
  const source =
    (migration ? env.DIRECT_URL || env.DATABASE_URL_UNPOOLED : undefined) || env.DATABASE_URL;
  if (!source && (env.NODE_ENV === 'production' || env.VERCEL)) {
    throw new Error('DATABASE_URL is required for hosted deployments.');
  }
  let url: URL;
  try {
    url = new URL(source || localDatabaseUrl);
  } catch {
    throw new Error('Database connection must be a valid PostgreSQL URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol))
    throw new Error('Use a PostgreSQL connection URL, not a Supabase project/API URL.');
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  const mode = url.searchParams.get('sslmode');
  if (!local && mode === 'disable')
    throw new Error('TLS cannot be disabled for a remote database.');
  if (['sslrootcert', 'sslcert', 'sslkey'].some((key) => url.searchParams.has(key)))
    throw new Error(
      'Use DATABASE_SSL_CA for a custom CA instead of certificate paths in the connection URL.',
    );
  url.searchParams.delete('sslmode');
  url.searchParams.delete('uselibpqcompat');
  const ca =
    env.DATABASE_SSL_CA?.replace(/\\n/g, '\n') ||
    (url.hostname.endsWith('.supabase.co') || url.hostname.endsWith('.pooler.supabase.com')
      ? supabaseRootCA
      : undefined);
  const useTLS = !local || (!!mode && mode !== 'disable');
  const max = Number(env.DB_POOL_MAX || (env.VERCEL ? 3 : 12));
  if (!Number.isInteger(max) || max < 1 || max > 20)
    throw new Error('DB_POOL_MAX must be an integer between 1 and 20.');
  return {
    connectionString: url.toString(),
    ssl: useTLS ? { rejectUnauthorized: true, ...(ca ? { ca } : {}) } : false,
    max: migration ? 1 : max,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    maxLifetimeSeconds: 300,
    allowExitOnIdle: true,
  };
}
export function assertDemoSeedAllowed(env: NodeJS.ProcessEnv = process.env) {
  const url = new URL(env.DATABASE_URL || localDatabaseUrl);
  if (
    env.NODE_ENV === 'production' ||
    env.VERCEL ||
    !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ||
    env.ALLOW_DEMO_SEED !== 'true'
  ) {
    throw new Error(
      'Demo seeding is restricted to explicit local development runs. Use npm run db:seed:demo with a local database.',
    );
  }
}
export function databaseError(error: unknown) {
  // Do not print connection URLs, credentials, query parameters, or driver stacks.
  const code =
    (error as { code?: string; cause?: { code?: string } })?.code ||
    (error as { cause?: { code?: string } })?.cause?.code;
  return code && /^[A-Z0-9_]+$/.test(code)
    ? `Database operation failed (${code}). Check connectivity, credentials, TLS certificates, and database permissions.`
    : 'Database operation failed. Check your connection configuration and database permissions.';
}
