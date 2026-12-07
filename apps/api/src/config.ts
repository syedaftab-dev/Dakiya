import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const vercelOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : '',
].filter(Boolean);

const configuredOrigins = (process.env.WEB_ORIGIN ?? 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isVercel: process.env.VERCEL === '1',
  databaseUrl: process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || '',
  webOrigin: Array.from(new Set([...configuredOrigins, ...vercelOrigins])).join(','),
  sessionSecret: process.env.SESSION_SECRET ?? 'local-dev-session-secret-change-in-prod',
  ollamaUrl: (process.env.OLLAMA_URL ?? '').trim(),
  ollamaModel: (process.env.OLLAMA_MODEL ?? 'qwen2.5:7b-instruct').trim(),
  smtp: {
    host: process.env.SMTP_HOST ?? 'localhost',
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.SMTP_FROM ?? 'Dakiya <noreply@dakiya.local>',
  },
};
