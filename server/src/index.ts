import { app } from './app.js';
import { pool } from './db/index.js';
const port = Number(process.env.PORT || process.env.API_PORT || 4000);
const host = process.env.HOST || (process.env.VERCEL ? '0.0.0.0' : '127.0.0.1');
const server = app.listen(port, host, () =>
  console.log(`Stockly API: http://${host}:${port}`),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      void pool.end().then(() => process.exit(0));
    }),
  );
