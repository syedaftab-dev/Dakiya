import { describe, expect, it } from 'vitest';
import { extractDomain, generateEmailPatterns } from '../src/services/emailfind/finder.js';
import { assertSelfRecipientOnly } from '../src/services/send/mailer.js';

describe('email pattern finder and self-send guard', () => {
  it('extracts clean domain from URLs', () => {
    expect(extractDomain('https://www.Sarvam.ai/about')).toBe('sarvam.ai');
    expect(extractDomain('http://setu.co/')).toBe('setu.co');
  });

  it('generates 6 ordered email pattern candidates', () => {
    const patterns = generateEmailPatterns('Nithin Kamath', 'https://zerodha.com');
    expect(patterns.map((p) => p.address)).toEqual([
      'nithin@zerodha.com',
      'nithin.kamath@zerodha.com',
      'n.kamath@zerodha.com',
      'nithink@zerodha.com',
      'nithin_kamath@zerodha.com',
      'kamath@zerodha.com',
    ]);
    expect(patterns[0]?.priorConfidence).toBeGreaterThan(patterns[1]?.priorConfidence ?? 0);
  });

  it('enforces test-send recipient matches logged-in user email', () => {
    expect(() =>
      assertSelfRecipientOnly('student@iiit.ac.in', 'student@iiit.ac.in')
    ).not.toThrow();

    expect(() =>
      assertSelfRecipientOnly('student@iiit.ac.in', 'founder@startup.in')
    ).toThrow(/Forbidden/);
  });
});
