import dns from 'node:dns/promises';
import net from 'node:net';
import type { EmailCandidateStatus } from '@dakiya/shared';

export interface EmailPatternCandidate {
  address: string;
  pattern: 'first' | 'first.last' | 'f.last' | 'firstl' | 'first_last' | 'last';
  priorConfidence: number;
}

export interface DomainCheckResult {
  domain: string;
  mxOk: boolean;
  mxRecords: string[];
  spfOk: boolean;
  isFreeOrDisposable: boolean;
  catchAll: boolean | null;
  status: EmailCandidateStatus;
  notes: string;
}

const FREE_OR_DISPOSABLE_DOMAINS = new Set([
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'proton.me',
  'protonmail.com',
  'mailinator.com',
  'guerrillamail.com',
  'yopmail.com',
  'tempmail.com',
]);

function cleanNamePart(part: string): string {
  return part
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z]/g, '');
}

export function extractDomain(websiteOrDomain: string): string {
  const trimmed = websiteOrDomain.trim().toLowerCase();
  const withoutProtocol = trimmed.replace(/^https?:\/\//, '').replace(/^www\./, '');
  return withoutProtocol.split(/[/?#]/)[0] ?? trimmed;
}

export function generateEmailPatterns(fullName: string, domainInput: string): EmailPatternCandidate[] {
  const domain = extractDomain(domainInput);
  const parts = fullName
    .trim()
    .split(/\s+/)
    .map(cleanNamePart)
    .filter(Boolean);

  if (parts.length === 0 || !domain) return [];
  const first = parts[0]!;
  const last = parts.length > 1 ? parts[parts.length - 1]! : '';

  const candidates: EmailPatternCandidate[] = [
    { address: `${first}@${domain}`, pattern: 'first', priorConfidence: 0.48 },
  ];

  if (last && last !== first) {
    candidates.push(
      { address: `${first}.${last}@${domain}`, pattern: 'first.last', priorConfidence: 0.32 },
      { address: `${first[0]}.${last}@${domain}`, pattern: 'f.last', priorConfidence: 0.09 },
      { address: `${first}${last[0]}@${domain}`, pattern: 'firstl', priorConfidence: 0.05 },
      { address: `${first}_${last}@${domain}`, pattern: 'first_last', priorConfidence: 0.04 },
      { address: `${last}@${domain}`, pattern: 'last', priorConfidence: 0.02 }
    );
  }

  return candidates;
}

async function probeSmtpCatchAll(mxHost: string, domain: string): Promise<boolean | null> {
  // Non-invasive catch-all probe to a clearly non-existent mailbox alias.
  // Never probes real founder addresses; returns null if port 25 is blocked or times out.
  return new Promise((resolve) => {
    const socket = net.createConnection({ host: mxHost, port: 25 });
    let stage = 0;
    let buffer = '';
    const timer = setTimeout(() => {
      socket.destroy();
      resolve(null);
    }, 3500);

    const finish = (val: boolean | null) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(val);
    };

    socket.on('error', () => finish(null));
    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      if (!buffer.includes('\n')) return;
      const lines = buffer.trim().split(/\r?\n/);
      const lastLine = lines[lines.length - 1] ?? '';
      if (!/^\d{3}\s/.test(lastLine)) return;
      const code = Number(lastLine.slice(0, 3));
      buffer = '';

      if (stage === 0 && code === 220) {
        stage = 1;
        socket.write('EHLO dakiya-check.local\r\n');
      } else if (stage === 1 && code >= 200 && code < 300) {
        stage = 2;
        socket.write('MAIL FROM:<probe@dakiya-check.local>\r\n');
      } else if (stage === 2 && code >= 200 && code < 300) {
        stage = 3;
        const randomAlias = `dakiya-nonexistent-${Date.now()}`;
        socket.write(`RCPT TO:<${randomAlias}@${domain}>\r\n`);
      } else if (stage === 3) {
        socket.write('QUIT\r\n');
        if (code >= 200 && code < 300) {
          finish(true);
        } else if (code >= 500) {
          finish(false);
        } else {
          finish(null);
        }
      } else {
        finish(null);
      }
    });
  });
}

export async function checkDomainDns(
  domainInput: string,
  options?: { probeCatchAll?: boolean }
): Promise<DomainCheckResult> {
  const domain = extractDomain(domainInput);
  if (!domain || !domain.includes('.')) {
    return {
      domain,
      mxOk: false,
      mxRecords: [],
      spfOk: false,
      isFreeOrDisposable: false,
      catchAll: null,
      status: 'invalid',
      notes: 'Invalid domain format',
    };
  }

  const isFreeOrDisposable = FREE_OR_DISPOSABLE_DOMAINS.has(domain);
  if (isFreeOrDisposable) {
    return {
      domain,
      mxOk: true,
      mxRecords: [],
      spfOk: false,
      isFreeOrDisposable: true,
      catchAll: null,
      status: 'risky',
      notes: 'Free or disposable domain — not a company domain',
    };
  }

  let mxRecords: string[] = [];
  let mxOk = false;
  try {
    const resolved = await dns.resolveMx(domain);
    mxRecords = resolved.sort((a, b) => a.priority - b.priority).map((r) => r.exchange);
    mxOk = mxRecords.length > 0;
  } catch {
    mxOk = false;
  }

  let spfOk = false;
  try {
    const txtRecords = await dns.resolveTxt(domain);
    spfOk = txtRecords.some((chunks) => chunks.join('').toLowerCase().includes('v=spf1'));
  } catch {
    spfOk = false;
  }

  if (!mxOk) {
    return {
      domain,
      mxOk: false,
      mxRecords: [],
      spfOk,
      isFreeOrDisposable: false,
      catchAll: null,
      status: 'invalid',
      notes: 'No MX records found via DNS',
    };
  }

  let catchAll: boolean | null = null;
  if (options?.probeCatchAll && mxRecords[0]) {
    catchAll = await probeSmtpCatchAll(mxRecords[0], domain);
  }

  const status: EmailCandidateStatus =
    catchAll === true ? 'catch_all' : mxOk ? 'domain_ok' : 'unverified';

  const notesParts = [
    `MX: ${mxRecords[0]}`,
    spfOk ? 'SPF present' : 'No SPF TXT',
    catchAll === true
      ? 'Catch-all enabled (cannot verify individual mailboxes without paid API)'
      : catchAll === false
        ? 'Rejects random mailbox (not catch-all)'
        : 'Catch-all not probed (DNS-only mode or port 25 blocked)',
  ];

  return {
    domain,
    mxOk,
    mxRecords,
    spfOk,
    isFreeOrDisposable: false,
    catchAll,
    status,
    notes: notesParts.join(' · '),
  };
}
