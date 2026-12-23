import { app } from './app.js';
import { pool } from './db/index.js';
const port = Number(process.env.API_PORT || 4000);
const server = app.listen(port, '127.0.0.1', () =>
  console.log(`Stockly API: http://localhost:${port}`),
);
for (const signal of ['SIGINT', 'SIGTERM'])
  process.on(signal, () =>
    server.close(() => {
      void pool.end().then(() => process.exit(0));
    }),
  );
