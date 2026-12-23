import { spawnSync } from 'node:child_process';
const result = spawnSync('npm', ['run', 'db:seed', '-w', 'server'], {
  env: { ...process.env, ALLOW_DEMO_SEED: 'true' },
  stdio: 'inherit',
});
process.exitCode = result.status ?? 1;
