import { describe, it, expect } from 'vitest';
import { connectionConfig, assertDemoSeedAllowed, databaseError } from '../src/db/config.js';
describe('hosted connection and seed safeguards', () => {
  it('requires an explicit database on Vercel and production', () => {
    expect(() => connectionConfig({ VERCEL: '1' })).toThrow('DATABASE_URL');
    expect(() => connectionConfig({ NODE_ENV: 'production' })).toThrow('DATABASE_URL');
  });
  it('uses verified TLS and bounded pooling for Supabase transaction connections', () => {
    const c = connectionConfig({
      VERCEL: '1',
      DATABASE_URL:
        'postgresql://postgres.project:secret@aws-0-region.pooler.supabase.com:6543/postgres?sslmode=require',
    });
    expect(c.ssl).toMatchObject({
      rejectUnauthorized: true,
      ca: expect.stringContaining('BEGIN CERTIFICATE'),
    });
    expect(c.max).toBe(3);
    expect(c.connectionString).not.toContain('sslmode');
    expect(c.connectionTimeoutMillis).toBe(10000);
  });
  it('uses DIRECT_URL or DATABASE_URL_UNPOOLED only for migration connections', () => {
    const env = {
      DATABASE_URL: 'postgres://user:pw@runtime.example/db',
      DIRECT_URL: 'postgres://user:pw@session.example/db',
      DATABASE_URL_UNPOOLED: 'postgres://user:pw@direct.example/db',
    };
    expect(connectionConfig(env).connectionString).toContain('runtime.example');
    expect(connectionConfig(env, true).connectionString).toContain('session.example');
    expect(connectionConfig({ ...env, DIRECT_URL: undefined }, true).connectionString).toContain(
      'direct.example',
    );
    expect(connectionConfig(env, true).max).toBe(1);
  });
  it('supports a trusted CA and rejects remote TLS disablement', () => {
    expect(
      connectionConfig({
        DATABASE_URL: 'postgres://user:pw@remote.example/db',
        DATABASE_SSL_CA: 'first\\nsecond',
      }).ssl,
    ).toEqual({ rejectUnauthorized: true, ca: 'first\nsecond' });
    expect(() =>
      connectionConfig({ DATABASE_URL: 'postgres://user:pw@remote.example/db?sslmode=disable' }),
    ).toThrow('TLS');
    expect(connectionConfig({}).ssl).toBe(false);
  });
  it('refuses demo seeding in production, Vercel, or remote databases even with opt-in', () => {
    for (const extra of [
      { NODE_ENV: 'production' },
      { VERCEL: '1' },
      { DATABASE_URL: 'postgres://user:pw@remote.example/db' },
    ])
      expect(() => assertDemoSeedAllowed({ ALLOW_DEMO_SEED: 'true', ...extra })).toThrow(
        'restricted',
      );
    expect(() => assertDemoSeedAllowed({})).toThrow('restricted');
    expect(() => assertDemoSeedAllowed({ ALLOW_DEMO_SEED: 'true' })).not.toThrow();
  });
  it('never includes connection secrets in CLI errors', () => {
    expect(databaseError(new Error('postgres://user:supersecret@host/db'))).not.toContain(
      'supersecret',
    );
    expect(databaseError({ code: 'ECONNREFUSED' })).toContain('ECONNREFUSED');
  });
});
