import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });
const [action, ...args] = process.argv.slice(2);
if (!['init', 'verify'].includes(action)) throw new Error('Use init or verify.');
const env = { ...process.env };
const fileArg = args.find((a) => a.startsWith('--env-file='));
if (fileArg) {
  const values = dotenv.parse(readFileSync(fileArg.slice('--env-file='.length)));
  if (!values.DATABASE_URL) throw new Error('The env file must define DATABASE_URL.');
  // A selected env file owns the target; never inherit an unrelated migration URL.
  env.DIRECT_URL = '';
  env.DATABASE_URL_UNPOOLED = '';
  env.DATABASE_SSL_CA = '';
  Object.assign(env, values);
}
if (args.includes('--session-pooler')) {
  const url = new URL(env.DATABASE_URL);
  if (!url.hostname.endsWith('.pooler.supabase.com'))
    throw new Error('--session-pooler requires a Supabase shared pooler DATABASE_URL.');
  url.port = '5432';
  env.DIRECT_URL = url.toString();
}
if (args.some((a) => a !== '--empty' && a !== '--session-pooler' && !a.startsWith('--env-file=')))
  throw new Error('Supported options: --env-file=/path/to/file --session-pooler, and --empty.');
const commands =
  action === 'init'
    ? [
        ['run', 'db:migrate', '-w', 'server'],
        ['run', 'db:verify', '-w', 'server', '--', '--empty'],
      ]
    : [
        [
          'run',
          'db:verify',
          '-w',
          'server',
          '--',
          ...(args.includes('--empty') ? ['--empty'] : []),
        ],
      ];
for (const command of commands) {
  const result = spawnSync('npm', command, { env, stdio: 'inherit' });
  if (result.status !== 0) {
    process.exitCode = result.status || 1;
    break;
  }
}
