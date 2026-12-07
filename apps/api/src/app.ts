import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import multer from 'multer';
import { config } from './config.js';
import { getDb } from './db/index.js';
import { createAuthRouter } from './routes/auth.js';
import { createDraftsRouter } from './routes/drafts.js';
import { createMethodRouter } from './routes/method.js';
import { createPeopleRouter } from './routes/people.js';
import { createProfileRouter } from './routes/profile.js';

export type DbClient = ReturnType<typeof getDb>;

export function createApp(db?: DbClient) {
  const app = express();
  const database = db ?? getDb();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: config.webOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  if (config.nodeEnv !== 'test') {
    app.use(
      '/api',
      rateLimit({
        windowMs: 60 * 1000,
        max: 180,
        standardHeaders: true,
        legacyHeaders: false,
      })
    );
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'dakiya-api' });
  });

  app.use('/api/auth', createAuthRouter(database));
  app.use('/api/profile', createProfileRouter(database));
  app.use('/api', createPeopleRouter(database));
  app.use('/api', createDraftsRouter(database));
  app.use('/api', createMethodRouter(database));

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        const maxMb = config.isVercel ? 4 : 5;
        return res
          .status(413)
          .json({ error: `Uploaded CV exceeds the ${maxMb} MB file size limit.` });
      }
      return res.status(400).json({ error: `Invalid upload: ${err.message}` });
    }
    const message = err instanceof Error ? err.message : 'Unexpected server error';
    if (config.nodeEnv !== 'test') {
      console.error('[dakiya-api error]', message);
    }
    res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
  });

  return app;
}
