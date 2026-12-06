import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PATTERNS: Array<{ name: string; regex: RegExp }> = [
  { name: 'OpenAI/Stripe-like secret key', regex: /\b(?:sk|rk)-(?:live|test|proj)-[A-Za-z0-9_-]{16,}\b/ },
  { name: 'AWS Access Key ID', regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'GitHub PAT', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/ },
  { name: 'Google API key', regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: 'Private key block', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { name: 'Postgres URL with non-local credentials', regex: /postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@(?!localhost|127\.0\.0\.1)[^\s]+/ },
];

const repoRoot = execSync('git rev-parse --show-toplevel', { encoding: 'utf8' }).trim();
const tracked = execSync('git ls-files', { cwd: repoRoot, encoding: 'utf8' })
  .split(/\r?\n/)
  .map((f) => f.trim())
  .filter(Boolean);

const findings: Array<{ file: string; rule: string }> = [];

for (const rel of tracked) {
  if (rel.endsWith('.png') || rel.endsWith('.jpg') || rel.endsWith('.woff2')) continue;
  if (rel === 'scripts/check-secrets.ts') continue;
  const full = path.resolve(repoRoot, rel);
  if (!fs.existsSync(full)) continue;
  const content = fs.readFileSync(full, 'utf8');
  for (const p of PATTERNS) {
    if (p.regex.test(content)) {
      findings.push({ file: rel, rule: p.name });
    }
  }
}

if (findings.length > 0) {
  console.error('Potential secrets detected in tracked files:');
  for (const f of findings) {
    console.error(` - ${f.file}: ${f.rule}`);
  }
  process.exit(1);
}

console.log(`Secret scan clean across ${tracked.length} tracked files.`);
