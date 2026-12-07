import { config } from './config.js';
import { createApp } from './app.js';

const app = createApp();

if (!config.isVercel && !process.env.VERCEL_ENV) {
  app.listen(config.port, () => {
    console.log(`Dakiya API listening on http://localhost:${config.port}`);
  });
}

export default app;
