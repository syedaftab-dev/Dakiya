import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp, type DbClient } from '../src/app.js';
import { SESSION_COOKIE_NAME, signSessionToken } from '../src/lib/auth.js';

function createStubDb(): DbClient {
  const emptyChain = {
    from: () => emptyChain,
    where: () => emptyChain,
    limit: async () => [],
    orderBy: async () => [],
    then: (resolve: (val: unknown[]) => void) => resolve([]),
  };
  return {
    select: () => emptyChain,
    insert: () => ({
      values: () => ({
        returning: async () => [],
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: async () => [],
        }),
      }),
    }),
    delete: () => ({
      where: async () => [],
    }),
  } as unknown as DbClient;
}

describe('Express API routes and security guards', () => {
  it('GET /api/health returns 200 ok', async () => {
    const app = createApp(createStubDb());
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
  });

  it('rejects unauthenticated profile and draft requests with 401', async () => {
    const app = createApp(createStubDb());
    const resProfile = await request(app).get('/api/profile');
    expect(resProfile.status).toBe(401);

    const resApprove = await request(app).post('/api/drafts/11111111-1111-4111-8111-111111111111/approve');
    expect(resApprove.status).toBe(401);
  });

  it('validates signup payload with Zod and returns 400 on short password', async () => {
    const app = createApp(createStubDb());
    const res = await request(app).post('/api/auth/signup').send({
      name: 'Test User',
      email: 'test@example.com',
      password: '123',
    });
    expect(res.status).toBe(400);
  });

  it('GET /api/auth/me succeeds with valid signed cookie', async () => {
    const app = createApp(createStubDb());
    const token = signSessionToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'demo@dakiya.local',
      name: 'Demo Student',
    });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Cookie', `${SESSION_COOKIE_NAME}=${token}`);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('demo@dakiya.local');
  });
});
