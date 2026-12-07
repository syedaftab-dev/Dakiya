import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { config } from '../config.js';
import * as schema from './schema.js';

const { Pool } = pg;

export function createPool(connectionString = config.databaseUrl) {
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured. Copy .env.example to .env and set DATABASE_URL.');
  }
  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  return new Pool({
    connectionString,
    ssl: isLocal ? undefined : { rejectUnauthorized: false },
    max: config.isVercel ? 5 : 10,
  });
}

let cachedDb: ReturnType<typeof drizzle<typeof schema>> | null = null;
let cachedPool: pg.Pool | null = null;

export function getDb() {
  if (!cachedDb) {
    cachedPool = createPool();
    cachedDb = drizzle(cachedPool, { schema });
  }
  return cachedDb;
}

export async function closeDb() {
  if (cachedPool) {
    await cachedPool.end();
    cachedPool = null;
    cachedDb = null;
  }
}

export * from './schema.js';
