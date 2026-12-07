import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  detectMagicFormat,
  extractTextFromFile,
  parsedCvToFacts,
  parseCVTextDeterministic,
} from '../src/services/cv/parser.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.join(__dirname, 'fixtures');

describe('CV parser and magic-byte validation', () => {
  it('parses 3 distinct sample resume fixtures accurately', async () => {
    const r1 = await fs.readFile(path.join(FIXTURES_DIR, 'resume_1_iiit_rag.txt'), 'utf8');
    const p1 = parseCVTextDeterministic(r1);
    expect(p1.college).toContain('IIIT-DM Kurnool');
    expect(p1.graduation_year).toBe(2026);
    expect(p1.experience).toContain('Razorpay');
    expect(p1.projects[0]?.name).toBe('Tessera-RAG');
    expect(p1.skills).toContain('TypeScript');

    const r2 = await fs.readFile(path.join(FIXTURES_DIR, 'resume_2_fintech_intern.txt'), 'utf8');
    const p2 = parseCVTextDeterministic(r2);
    expect(p2.college).toContain('NIT Tiruchirappalli');
    expect(p2.hometown).toBe('Pune');
    expect(p2.experience).toContain('Cashfree Payments');
    expect(p2.skills).toContain('Go');
    expect(p2.skills).toContain('Kafka');

    const r3 = await fs.readFile(path.join(FIXTURES_DIR, 'resume_3_bits_saas.txt'), 'utf8');
    const p3 = parseCVTextDeterministic(r3);
    expect(p3.college).toContain('BITS Pilani');
    expect(p3.hometown).toBe('Hyderabad');
    expect(p3.experience).toContain('Postman');
    expect(p3.skills).toContain('PyTorch');
    expect(p3.links.github).toBe('https://github.com/kabir-ml');

    const facts = parsedCvToFacts(p1);
    expect(facts.some((f) => f.kind === 'college' && f.source === 'cv')).toBe(true);
    expect(facts.some((f) => f.kind === 'company' && f.value === 'Razorpay')).toBe(true);
  });

  it('validates magic bytes and rejects mismatched binary uploads', async () => {
    const fakePdf = Buffer.from('NOT_A_PDF_HEADER hello world', 'utf8');
    expect(detectMagicFormat(fakePdf)).toBe('text');
    await expect(extractTextFromFile(fakePdf, 'cv.pdf', 'application/pdf')).rejects.toThrow(
      /magic bytes/
    );

    const fakeDocx = Buffer.from('NOT_A_ZIP_HEADER hello world', 'utf8');
    await expect(
      extractTextFromFile(
        fakeDocx,
        'cv.docx',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
    ).rejects.toThrow(/magic bytes/);

    const binaryTxt = Buffer.from([0x00, 0x01, 0x02, 0x03, 0x41, 0x42]);
    expect(detectMagicFormat(binaryTxt)).toBe('binary');
    await expect(extractTextFromFile(binaryTxt, 'cv.txt', 'text/plain')).rejects.toThrow(
      /binary content/
    );
  });

  it('keeps college free of degree tokens and skips bullet-verb project leaks', () => {
    const sample = [
      'Aarav Test',
      'Education',
      'IIITDM Kurnool — B.Tech CSE (2022 - 2026)',
      'Projects',
      'Dakiya Grounded Outreach',
      '- Established GitHub Actions CI/CD pipeline with Docker and TypeScript',
      'Achievements',
      '- Finalist at Smart India Hackathon 2025',
    ].join('\n');

    const parsed = parseCVTextDeterministic(sample);
    expect(parsed.college).toBe('IIITDM Kurnool');
    expect(parsed.projects.some((p) => p.name.includes('Dakiya Grounded Outreach'))).toBe(true);
    expect(parsed.projects.some((p) => p.name.startsWith('Established'))).toBe(false);
    expect(parsed.projects.some((p) => p.name.includes('Finalist'))).toBe(false);
  });

  it('extracts text from a PDF buffer via lazy pdf-parse loader', async () => {
    const stream = 'BT /F1 12 Tf 20 80 Td (Dakiya Grounded Cold Email PDF Resume) Tj ET';
    const objs = [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 300 144] /Contents 5 0 R >>\nendobj\n',
      '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
      `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'utf8')} >>\nstream\n${stream}\nendstream\nendobj\n`,
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const o of objs) {
      offsets.push(Buffer.byteLength(pdf, 'utf8'));
      pdf += o;
    }
    const xrefOffset = Buffer.byteLength(pdf, 'utf8');
    pdf +=
      `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
      offsets
        .slice(1)
        .map((n) => `${String(n).padStart(10, '0')} 00000 n \n`)
        .join('') +
      `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    const extracted = await extractTextFromFile(
      Buffer.from(pdf, 'utf8'),
      'resume.pdf',
      'application/pdf'
    );
    expect(extracted).toContain('Dakiya Grounded Cold Email PDF Resume');
  });
});
