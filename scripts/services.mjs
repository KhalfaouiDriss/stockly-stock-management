import { spawn } from 'node:child_process';
import { mkdirSync, openSync, readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import dotenv from 'dotenv';
dotenv.config({ quiet: true });
const file = '.run/dev.pid',
  command = process.argv[2] || 'start';
const pid = existsSync(file) ? Number(readFileSync(file, 'utf8')) : 0;
const alive = (id) => {
  try {
    process.kill(id, 0);
    return true;
  } catch {
    return false;
  }
};
if (command === 'stop') {
  if (pid && alive(pid)) {
    process.kill(-pid, 'SIGTERM');
    console.log('Stopped Stockly development processes.');
  }
  if (existsSync(file)) unlinkSync(file);
} else if (command === 'status') {
  console.log(
    pid && alive(pid)
      ? `Stockly development process is running (PID ${pid}).`
      : 'Stockly background process is stopped.',
  );
} else if (command === 'start') {
  if (pid && alive(pid)) {
    console.log(`Stockly is already running (PID ${pid}).`);
    process.exit(0);
  }
  for (const port of [process.env.API_PORT || 4000, process.env.CLIENT_PORT || 5174]) {
    try {
      await fetch(`http://127.0.0.1:${port}`, { signal: AbortSignal.timeout(1000) });
      throw new Error(`Port ${port} is occupied; stop its owner or change .env first.`);
    } catch (error) {
      if (error.message.includes('occupied')) throw error;
    }
  }
  mkdirSync('.run', { recursive: true });
  const log = openSync('.run/dev.log', 'a');
  const child = spawn('npm', ['run', 'dev'], {
    detached: true,
    stdio: ['ignore', log, log],
    env: process.env,
  });
  writeFileSync(file, String(child.pid));
  child.unref();
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      const [api, ui] = await Promise.all([
        fetch(`http://127.0.0.1:${process.env.API_PORT || 4000}/api/health`),
        fetch(`http://127.0.0.1:${process.env.CLIENT_PORT || 5174}`),
      ]);
      if (api.ok && ui.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) {
    console.error('Startup did not become healthy. Inspect .run/dev.log.');
    process.exitCode = 1;
  } else
    console.log(
      `Stockly is running: UI http://localhost:${process.env.CLIENT_PORT || 5174}, API http://localhost:${process.env.API_PORT || 4000}. Logs: .run/dev.log`,
    );
} else throw new Error('Use start, stop, or status.');
