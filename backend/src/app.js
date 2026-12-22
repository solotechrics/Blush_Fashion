import express from 'express';
import cors from 'cors';
import { catalog } from './routes/catalog.js';
import { commerce } from './routes/commerce.js';
import { admin, uploadDirectory } from './routes/admin.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: process.env.WEB_ORIGIN || 'http://localhost:5173' }));
  app.use(express.json({ limit: '1mb' }));
  app.use('/uploads', express.static(uploadDirectory));
  app.get('/api/health', (_req, res) => res.json({ data: { status: 'ok' } }));
  app.use('/api', catalog);
  app.use('/api/admin', admin);
  app.use('/api', commerce);
  app.use((_req, res) => res.status(404).json({ error: { message: 'Endpoint not found.' } }));
  app.use((error, _req, res, _next) => {
    const status = error.status || (['ValidationError', 'CastError', 'MulterError'].includes(error.name) ? 400 : error.code === 11000 ? 409 : 500);
    const message = error.code === 11000 ? 'An item with that email, slug or SKU already exists.' : status === 500 ? 'Something went wrong. Please try again.' : error.message;
    if (status === 500) console.error(error);
    res.status(status).json({ error: { message } });
  });
  return app;
}
