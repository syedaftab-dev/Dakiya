import { describe, expect, it } from 'vitest';
import { parseCVTextDeterministic, parsedCvToFacts } from '../src/services/cv/parser.js';

const SAMPLE_CV = `
Aarav Sharma
Bengaluru, India | https://github.com/aarav-dev | https://linkedin.com/in/aarav

Education
IIIT-DM Kurnool — B.Tech in Computer Science (2022 - 2026)

Experience
Backend Intern at Razorpay (May 2025 - Jul 2025)

Projects
Tessera-RAG — Hybrid retrieval pipeline using TypeScript, PostgreSQL, and pgvector https://github.com/aarav-dev/tessera-rag
PulseQueue — Lightweight Redis job runner in Node.js

Skills
TypeScript, Node.js, PostgreSQL, React, Python, Docker, RAG

Interests
Developer tools, Fintech infrastructure, Applied AI
`;

describe('CV parser', () => {
  it('extracts college, graduation year, companies, projects, skills, and links deterministically', () => {
    const parsed = parseCVTextDeterministic(SAMPLE_CV);
    expect(parsed.college).toContain('IIIT-DM Kurnool');
    expect(parsed.graduation_year).toBe(2026);
    expect(parsed.hometown).toBe('Bengaluru');
    expect(parsed.experience).toContain('Razorpay');
    expect(parsed.projects.length).toBeGreaterThanOrEqual(2);
    expect(parsed.projects[0]?.name).toBe('Tessera-RAG');
    expect(parsed.projects[0]?.url).toBe('https://github.com/aarav-dev/tessera-rag');
    expect(parsed.skills).toContain('TypeScript');
    expect(parsed.skills).toContain('PostgreSQL');
    expect(parsed.links.github).toBe('https://github.com/aarav-dev');
  });

  it('converts parsed CV into deduplicated CV facts', () => {
    const parsed = parseCVTextDeterministic(SAMPLE_CV);
    const facts = parsedCvToFacts(parsed);
    expect(facts.some((f) => f.kind === 'college' && f.source === 'cv')).toBe(true);
    expect(facts.some((f) => f.kind === 'company' && f.value === 'Razorpay')).toBe(true);
    expect(facts.some((f) => f.kind === 'project' && f.value.includes('Tessera-RAG'))).toBe(true);
  });
});
