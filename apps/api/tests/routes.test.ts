import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { startFakeSmtpServer } from './helpers/fake-smtp.js';
import { createSeededMemoryDb } from './helpers/memory-db.js';

describe('Express API routes, full user flow, and security guards', () => {
  it('GET /api/health returns 200 ok', async () => {
    const { db } = await createSeededMemoryDb();
    const app = createApp(db);
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('rejects unauthenticated profile and draft requests with 401', async () => {
    const { db } = await createSeededMemoryDb();
    const app = createApp(db);

    const resProfile = await request(app).get('/api/profile');
    expect(resProfile.status).toBe(401);

    const resApprove = await request(app).post(
      '/api/drafts/11111111-1111-4111-8111-111111111111/approve'
    );
    expect(resApprove.status).toBe(401);
  });

  it('validates signup payload with Zod and returns 400 on short password', async () => {
    const { db } = await createSeededMemoryDb();
    const app = createApp(db);
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Test User',
      email: 'test@example.com',
      password: '123',
    });
    expect(res.status).toBe(400);
  });

  it('executes full end-to-end flow and enforces grounding & self-only test-send guards', async () => {
    const { db } = await createSeededMemoryDb();
    const app = createApp(db);
    const agent = request.agent(app);

    // 1. Signup (sets httpOnly session cookie)
    const signup = await agent.post('/api/auth/signup').send({
      name: 'Riya Deshmukh',
      email: 'riya.student@nit.ac.in',
      password: 'strong-password-123',
    });
    expect(signup.status).toBe(201);
    const setCookieHeader = signup.headers['set-cookie']?.[0] ?? '';
    expect(setCookieHeader).toContain('HttpOnly');

    // 2. Reject invalid spoofed PDF upload cleanly with 400 (not 500)
    const badUpload = await agent
      .post('/api/profile/upload')
      .attach('cv', Buffer.from('NOT_A_PDF_HEADER fake'), { filename: 'spoof.pdf', contentType: 'application/pdf' });
    expect(badUpload.status).toBe(400);
    expect(badUpload.body.error).toMatch(/magic bytes/i);

    // 2b. Upload CV text
    const upload = await agent.post('/api/profile/upload').send({
      rawText: [
        'Riya Deshmukh',
        'Pune, India',
        'Education',
        'NIT Tiruchirappalli — B.Tech CSE (2022 - 2026)',
        'Experience',
        'Software Intern at Cashfree Payments (2025)',
        'Projects',
        'UPI-Ledger — Settlement service in Go and PostgreSQL',
        'Skills',
        'Go, TypeScript, PostgreSQL, React, Kafka',
      ].join('\n'),
    });
    expect(upload.status).toBe(200);
    expect(upload.body.facts.length).toBeGreaterThanOrEqual(4);

    // 3. Save answers & confirm facts
    const answers = await agent.post('/api/profile/answers').send({
      college: 'NIT Tiruchirappalli',
      currentCity: 'Bengaluru',
      interests: ['Fintech', 'Developer Tools'],
      confirm: true,
    });
    expect(answers.status).toBe(200);

    // 4. Run ranking
    const matchRes = await agent.post('/api/match/run');
    expect(matchRes.status).toBe(200);
    expect(matchRes.body.total).toBeGreaterThanOrEqual(250);

    // 5. Browse people with >100 page limit & trigram search
    const fullListRes = await agent.get('/api/people?limit=400');
    expect(fullListRes.status).toBe(200);
    expect(fullListRes.body.items.length).toBeGreaterThan(100);

    const peopleRes = await agent.get('/api/people?q=Sarvm');
    expect(peopleRes.status).toBe(200);
    expect(peopleRes.body.items.some((p: any) => p.startup.name === 'Sarvam AI')).toBe(true);

    const topFounderId = peopleRes.body.items[0].id as string;

    // 6. Generate grounded draft (JSON mode and SSE mode)
    const genRes = await agent.post('/api/drafts/generate').send({
      founderIds: [topFounderId],
      tone: 'warm',
      ask: 'call',
    });
    expect(genRes.status).toBe(201);
    const draftId = genRes.body.drafts[0].draft.id as string;

    const sseRes = await agent
      .post('/api/drafts/generate?stream=1')
      .set('Accept', 'text/event-stream')
      .send({
        founderIds: [topFounderId],
        tone: 'direct',
        ask: 'feedback',
      });
    expect(sseRes.status).toBe(200);
    expect(sseRes.text).toContain('event: progress');
    expect(sseRes.text).toContain('event: done');

    // 7. Edit draft to inject an invented company & metric -> approve MUST be blocked (400)
    const badPatch = await agent.patch(`/api/drafts/${draftId}`).send({
      subject: 'Quick note',
      body: 'Hi there,\n\nI built search infra at Anthropic and improved throughput by 900%.\n\nOpen to a chat?',
    });
    expect(badPatch.status).toBe(200);
    expect(badPatch.body.draft.lint.ok).toBe(false);

    const blockedApprove = await agent.post(`/api/drafts/${draftId}/approve`);
    expect(blockedApprove.status).toBe(400);
    expect(blockedApprove.body.error).toContain('Cannot approve');

    // 8. Regenerate clean grounded draft & approve (200)
    const cleanGen = await agent.post('/api/drafts/generate').send({
      founderIds: [topFounderId],
      tone: 'warm',
      ask: 'call',
    });
    const cleanDraftId = cleanGen.body.drafts[0].draft.id as string;
    const okApprove = await agent.post(`/api/drafts/${cleanDraftId}/approve`);
    expect(okApprove.status).toBe(200);
    expect(okApprove.body.draft.status).toBe('approved');

    // 9. Test-send guard MUST refuse any recipient other than logged-in user's own email
    const forbiddenSend = await agent
      .post(`/api/drafts/${cleanDraftId}/test-send`)
      .send({ to: 'founder@sarvam.ai' });
    expect(forbiddenSend.status).toBe(403);
    expect(forbiddenSend.body.error).toContain('Forbidden');

    // 9b. Test-send to logged-in user's own email succeeds via local SMTP
    const smtp = await startFakeSmtpServer();
    const prevHost = process.env.SMTP_HOST;
    const prevPort = process.env.SMTP_PORT;
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = String(smtp.port);
    try {
      const okSend = await agent.post(`/api/drafts/${cleanDraftId}/test-send`).send({});
      expect(okSend.status).toBe(200);
      expect(okSend.body.draft.status).toBe('test_sent');
      expect(smtp.messages).toHaveLength(1);
      expect(smtp.messages[0]?.rcptTo).toEqual(['riya.student@nit.ac.in']);
    } finally {
      process.env.SMTP_HOST = prevHost;
      process.env.SMTP_PORT = prevPort;
      await smtp.close();
    }

    // 10. Status update & pipeline funnel counts
    const statusRes = await agent.patch(`/api/drafts/${cleanDraftId}/status`).send({
      status: 'sent',
      note: 'Sent manually from Gmail',
    });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.draft.status).toBe('sent');

    const pipelineRes = await agent.get('/api/pipeline');
    expect(pipelineRes.status).toBe(200);
    expect(pipelineRes.body.counts.sent).toBe(1);
    expect(pipelineRes.body.items[0]?.latestNote).toBe('Sent manually from Gmail');

    // 10b. Re-sending test email after marking sent must preserve 'sent' status
    const smtpAfterSent = await startFakeSmtpServer();
    const prevHost2 = process.env.SMTP_HOST;
    const prevPort2 = process.env.SMTP_PORT;
    process.env.SMTP_HOST = '127.0.0.1';
    process.env.SMTP_PORT = String(smtpAfterSent.port);
    try {
      const retestRes = await agent.post(`/api/drafts/${cleanDraftId}/test-send`).send({});
      expect(retestRes.status).toBe(200);
      expect(retestRes.body.draft.status).toBe('sent');
    } finally {
      process.env.SMTP_HOST = prevHost2;
      process.env.SMTP_PORT = prevPort2;
      await smtpAfterSent.close();
    }

    // 11. Method stats returns live corpus counts and report markdown
    const methodRes = await agent.get('/api/method/stats');
    expect(methodRes.status).toBe(200);
    expect(methodRes.body.startupsCount).toBeGreaterThanOrEqual(100);
    expect(methodRes.body.foundersCount).toBeGreaterThanOrEqual(250);
    expect(methodRes.body.emailSampleMarkdown).toContain('sarvam.ai');
    expect(methodRes.body.sourcesMarkdown.length).toBeGreaterThan(0);
  });
});
