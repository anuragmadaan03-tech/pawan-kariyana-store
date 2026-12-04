import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase } from './server/db.ts';
import { authRouter } from './server/routes/auth.ts';
import { customerRouter } from './server/routes/customer.ts';
import { ownerRouter } from './server/routes/owner.ts';
import { publicRouter } from './server/routes/public.ts';

async function startServer() {
  initDatabase();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '18mb' }));
  app.use(express.urlencoded({ extended: true, limit: '18mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, store: 'Pawan Karyana Store' });
  });

  app.use('/api/auth', authRouter);
  app.use('/api', publicRouter);
  app.use('/api', customerRouter);
  app.use('/api', ownerRouter);

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pawan Karyana Store server running on http://0.0.0.0:${PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      try {
        db.pragma('wal_checkpoint(TRUNCATE)');
        db.close();
      } catch {
        // Ignore close errors during shutdown
      }
      process.exit(0);
    });
    setTimeout(() => {
      try {
        db.close();
      } catch {
        // Ignore
      }
      process.exit(0);
    }, 1500);
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
