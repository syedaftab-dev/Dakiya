import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const srcDataDir = path.join(repoRoot, 'data');
const destDataDir = path.join(repoRoot, 'apps', 'api', 'dist', 'data');

fs.mkdirSync(destDataDir, { recursive: true });
for (const filename of ['email_sample_report.md', 'sources.md']) {
  const src = path.join(srcDataDir, filename);
  const dest = path.join(destDataDir, filename);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, dest);
  }
}
