import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../../apps/api/src/app.js';
import { startFakeSmtpServer } from '../../apps/api/tests/helpers/fake-smtp.js';
import { createSeededMemoryDb } from '../../apps/api/tests/helpers/memory-db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(__dirname, '../../apps/web/dist');

async function main() {
  const smtp = await startFakeSmtpServer();
  process.env.SMTP_HOST = '127.0.0.1';
  process.env.SMTP_PORT = String(smtp.port);

  const { db } = await createSeededMemoryDb();
  const app = createApp(db);

  // Expose a test-only inspection endpoint for E2E mail assertion
  app.get('/api/test-smtp-inbox', (_req, res) => {
    res.json({ messages: smtp.messages });
  });

  app.use(express.static(WEB_DIST));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(WEB_DIST, 'index.html'));
  });

  const port = Number(process.env.E2E_PORT ?? 4100);
  app.listen(port, '127.0.0.1', () => {
    console.log(`E2E server listening on http://127.0.0.1:${port} (fake SMTP port ${smtp.port})`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
