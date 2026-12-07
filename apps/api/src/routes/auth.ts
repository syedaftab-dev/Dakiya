import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { LoginSchema, SignupSchema } from '@dakiya/shared';
import { getDb, users } from '../db/index.js';
import {
  hashPassword,
  requireAuth,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
} from '../lib/auth.js';
import { config } from '../config.js';

export function createAuthRouter(db = getDb()) {
  const router = Router();

  const useSecureCookie = config.nodeEnv === 'production' || config.isVercel;
  const cookieOptions = {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: useSecureCookie,
    maxAge: 1000 * 60 * 60 * 24 * 7,
    path: '/',
  };

  router.post('/signup', async (req, res, next) => {
    try {
      const parsed = SignupSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
      }
      const email = parsed.data.email.toLowerCase();
      const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (existing.length > 0) {
        return res.status(409).json({ error: 'An account with that email already exists.' });
      }

      const pwHash = await hashPassword(parsed.data.password);
      const [created] = await db
        .insert(users)
        .values({ email, name: parsed.data.name, pwHash })
        .returning({ id: users.id, email: users.email, name: users.name });

      if (!created) {
        return res.status(500).json({ error: 'Failed to create user.' });
      }

      const token = signSessionToken({
        userId: created.id,
        email: created.email,
        name: created.name,
      });
      res.cookie(SESSION_COOKIE_NAME, token, cookieOptions);
      return res.status(201).json({ user: created });
    } catch (err) {
      next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const parsed = LoginSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'Enter a valid email and password.' });
      }
      const email = parsed.data.email.toLowerCase();
      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const valid = await verifyPassword(parsed.data.password, user.pwHash);
      if (!valid) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }
      const token = signSessionToken({
        userId: user.id,
        email: user.email,
        name: user.name,
      });
      res.cookie(SESSION_COOKIE_NAME, token, cookieOptions);
      return res.json({
        user: { id: user.id, email: user.email, name: user.name },
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/logout', (_req, res) => {
    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: useSecureCookie,
      path: '/',
    });
    return res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    return res.json({ user: req.user });
  });

  router.get('/session', (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = token ? verifySessionToken(token) : null;
    if (!session) {
      return res.json({ user: null });
    }
    return res.json({
      user: {
        id: session.userId,
        email: session.email,
        name: session.name,
      },
    });
  });

  return router;
}
