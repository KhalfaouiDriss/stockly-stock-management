import express from 'express';
import cors from 'cors';
import { ZodError } from 'zod';
import { api } from './routes/api.js';
import { AppError } from './services/errors.js';
export const app = express();
app.disable('x-powered-by');
app.use(
  cors({
    origin: [
      `http://localhost:${process.env.CLIENT_PORT || 5174}`,
      `http://127.0.0.1:${process.env.CLIENT_PORT || 5174}`,
    ],
  }),
);
app.use(express.json({ limit: '256kb' }));
app.use('/api', api);
app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (error instanceof ZodError) {
    res
      .status(400)
      .json({ error: error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
    return;
  }
  if (error instanceof AppError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  const code = error.code || error.cause?.code;
  if (code === '23505') {
    res.status(409).json({ error: 'This SKU or name already exists' });
    return;
  }
  if (code === '23503') {
    res.status(400).json({ error: 'The selected related record does not exist' });
    return;
  }
  if (code === '23514') {
    res.status(400).json({ error: 'Value violates a database constraint' });
    return;
  }
  if (error.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body exceeds the 256 KB limit' });
    return;
  }
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON body' });
    return;
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});
export default app;
