import { describe, expect, it } from 'vitest';
import { composeGroundedEmail } from '../src/services/compose/composer.js';
import { validateAndGroundEmail, type GroundingContext } from '../src/services/compose/validator.js';

const CTX: GroundingContext = {
  userName: 'Aarav Sharma',
  userFacts: [
    { id: 'f1', kind: 'college', value: 'IIIT-DM Kurnool', source: 'cv' },
    { id: 'f2', kind: 'project', value: 'Tessera-RAG (https://github.com/aarav-dev/tessera-rag)', source: 'cv' },
    { id: 'f3', kind: 'skill', value: 'TypeScript', source: 'cv' },
    { id: 'f4', kind: 'skill', value: 'RAG', source: 'cv' },
  ],
  founder: {
    name: 'Nikunj Verma',
    role: 'Co-founder & CEO',
    college: 'IIIT Hyderabad',
    prevCompanies: null,
    hometown: 'Pune',
    city: 'Pune',
    bio: 'Building signal-driven hiring workflows.',
  },
  startup: {
    name: 'Cutshort',
    website: 'https://cutshort.io',
    oneLiner: 'signal-driven tech hiring network connecting engineers and startups',
    sector: ['Hiring', 'B2B SaaS'],
    stage: 'Seed',
    hqCity: 'Pune',
    techTags: ['TypeScript', 'Node.js', 'React'],
    hiringSignal: 'Hiring product engineers',
    foundedYear: 2015,
  },
};

describe('grounded email composer & validator', () => {
  it('composes a grounded <=110-word email with 1 ask and follow-ups', async () => {
    const composed = await composeGroundedEmail(CTX, { tone: 'warm', ask: 'call' });
    expect(composed.lint.ok).toBe(true);
    expect(composed.lint.wordCount).toBeLessThanOrEqual(110);
    expect(composed.lint.askCount).toBe(1);
    expect(composed.claims.some((c) => c.factIds.length > 0)).toBe(true);
    expect(composed.followUps).toHaveLength(2);
    expect(composed.followUps[0]?.day).toBe(5);
    expect(composed.followUps[1]?.day).toBe(12);
  });

  it('blocks an invented claim (company, metric, or URL not in facts)', () => {
    const body = [
      'Hi Nikunj,',
      '',
      'I previously interned at Google and scaled queries by 400% at https://fake-portfolio.example.com.',
      '',
      'Open to a 15-minute chat this week?',
    ].join('\n');

    const result = validateAndGroundEmail('Quick note', body, CTX);
    expect(result.lint.ok).toBe(false);
    expect(result.lint.ungroundedSentences.length).toBeGreaterThan(0);
    const tokens = result.lint.ungroundedSentences[0]?.ungroundedTokens ?? [];
    expect(tokens).toContain('Google');
    expect(tokens).toContain('400%');
    expect(tokens).toContain('https://fake-portfolio.example.com');
  });

  it('flags banned generic phrases like "I hope this email finds you well" and "passionate"', () => {
    const body = [
      'Hi Nikunj,',
      '',
      'I hope this email finds you well. I am passionate about Cutshort.',
      '',
      'Open to a 15-minute chat?',
    ].join('\n');

    const result = validateAndGroundEmail('Hello Cutshort', body, CTX);
    expect(result.lint.ok).toBe(false);
    expect(result.lint.bannedPhrases).toContain('i hope this email finds you well');
    expect(result.lint.bannedPhrases).toContain('passionate');
  });

  it('discards Ollama polish and falls back to deterministic text if Ollama invents facts', async () => {
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          response: JSON.stringify({
            subject: 'IIIT + Cutshort — Stripe scale',
            body: 'Hi Nikunj,\n\nI scaled Stripe systems by 500% and want to chat.\n\nOpen to a 15-minute call?',
          }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )) as typeof fetch;

    try {
      const composed = await composeGroundedEmail(CTX, {
        tone: 'warm',
        ask: 'call',
        ollamaUrl: 'http://localhost:11434',
        ollamaModel: 'qwen2.5:7b-instruct',
      });
      expect(composed.usedOllama).toBe(false);
      expect(composed.lint.ok).toBe(true);
      expect(composed.body).not.toContain('Stripe');
      expect(composed.body).not.toContain('500%');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('formats verb-led project facts grammatically without "recently built Established..."', async () => {
    const verbProjectCtx: GroundingContext = {
      ...CTX,
      userFacts: [
        { id: 'f1', kind: 'college', value: 'IIITDM Kurnool', source: 'cv' },
        { id: 'f2', kind: 'project', value: 'Established GitHub Actions CI/CD workflow', source: 'cv' },
        { id: 'f3', kind: 'skill', value: 'TypeScript', source: 'cv' },
      ],
    };

    const composed = await composeGroundedEmail(verbProjectCtx, { tone: 'warm', ask: 'call' });
    expect(composed.lint.ok).toBe(true);
    expect(composed.body).not.toMatch(/recently built\s+established/i);
    expect(composed.subject).not.toContain('Established GitHub Actions CI/CD workflow');
  });
});
