import { describe, expect, it } from 'vitest';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from '../src/lib/auth.js';

describe('auth helpers', () => {
  it('hashes and verifies passwords with scrypt', async () => {
    const hash = await hashPassword('correct-horse-battery');
    expect(await verifyPassword('correct-horse-battery', hash)).toBe(true);
    expect(await verifyPassword('wrong-password', hash)).toBe(false);
  });

  it('signs and verifies session tokens', () => {
    const token = signSessionToken({
      userId: '11111111-1111-4111-8111-111111111111',
      email: 'student@example.com',
      name: 'Asha',
    });
    const payload = verifySessionToken(token);
    expect(payload?.email).toBe('student@example.com');
    expect(verifySessionToken(`${token}tampered`)).toBeNull();
  });
});
