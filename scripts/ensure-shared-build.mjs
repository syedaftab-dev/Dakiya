import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const sharedDir = path.join(repoRoot, 'packages', 'shared');
const srcDir = path.join(sharedDir, 'src');
const distDir = path.join(sharedDir, 'dist');
const lockDir = path.join(sharedDir, '.build-lock');
const sleepBuf = new Int32Array(new SharedArrayBuffer(4));

function sleepMs(ms) {
  Atomics.wait(sleepBuf, 0, 0, ms);
}

function newestMtimeMs(dir) {
  if (!fs.existsSync(dir)) return 0;
  let max = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      max = Math.max(max, newestMtimeMs(full));
    } else {
      max = Math.max(max, fs.statSync(full).mtimeMs);
    }
  }
  return max;
}

function isDistFresh() {
  const indexJs = path.join(distDir, 'index.js');
  const indexDts = path.join(distDir, 'index.d.ts');
  if (!fs.existsSync(indexJs) || !fs.existsSync(indexDts)) return false;
  const distTime = Math.min(fs.statSync(indexJs).mtimeMs, fs.statSync(indexDts).mtimeMs);
  const srcTime = Math.max(
    newestMtimeMs(srcDir),
    fs.statSync(path.join(sharedDir, 'tsconfig.json')).mtimeMs
  );
  return distTime >= srcTime;
}

function acquireLock() {
  const start = Date.now();
  while (true) {
    try {
      fs.mkdirSync(lockDir);
      return;
    } catch (err) {
      if (err && err.code !== 'EEXIST') throw err;
      try {
        const ageMs = Date.now() - fs.statSync(lockDir).mtimeMs;
        if (ageMs > 60_000) {
          fs.rmSync(lockDir, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() - start > 60_000) {
        throw new Error('Timed out waiting for @dakiya/shared build lock.');
      }
      sleepMs(50);
    }
  }
}

acquireLock();
try {
  if (!isDistFresh()) {
    // Clear stale composite incremental cache when dist/ was removed or out of sync
    fs.rmSync(path.join(sharedDir, 'tsconfig.tsbuildinfo'), { force: true });
    const require = createRequire(path.join(sharedDir, 'package.json'));
    const tscBin = require.resolve('typescript/bin/tsc');
    execFileSync(process.execPath, [tscBin, '-p', 'tsconfig.json'], {
      cwd: sharedDir,
      stdio: 'inherit',
    });
  }
} finally {
  fs.rmSync(lockDir, { recursive: true, force: true });
}
