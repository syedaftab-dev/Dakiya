import { describe, expect, it } from 'vitest';
import { extractDomain, generateEmailPatterns } from '../src/services/emailfind/patterns.js';

describe('email pattern generator (Indian & international formats)', () => {
  it('handles standard two-part names in prior confidence order', () => {
    const patterns = generateEmailPatterns('Nithin Kamath', 'https://zerodha.com');
    expect(patterns[0]?.address).toBe('nithin@zerodha.com');
    expect(patterns[1]?.address).toBe('nithin.kamath@zerodha.com');
    expect(patterns[2]?.address).toBe('n.kamath@zerodha.com');
    expect(patterns[3]?.address).toBe('nithink@zerodha.com');
    expect(patterns[4]?.address).toBe('nithin_kamath@zerodha.com');
  });

  it('handles middle names with first.m.last', () => {
    const patterns = generateEmailPatterns('Suresh Kumar Gupta', 'example.in');
    const addresses = patterns.map((p) => p.address);
    expect(addresses).toContain('suresh@example.in');
    expect(addresses).toContain('suresh.gupta@example.in');
    expect(addresses).toContain('suresh.k.gupta@example.in');
  });

  it('handles hyphenated surnames cleanly', () => {
    const patterns = generateEmailPatterns('Ananya Roy-Chowdhury', 'startup.in');
    const addresses = patterns.map((p) => p.address);
    expect(addresses).toContain('ananya@startup.in');
    expect(addresses).toContain('ananya.roychowdhury@startup.in');
    expect(addresses).toContain('ananya.roy-chowdhury@startup.in');
  });

  it('handles single names', () => {
    const patterns = generateEmailPatterns('Vimal', 'juspay.in');
    expect(patterns).toHaveLength(1);
    expect(patterns[0]?.address).toBe('vimal@juspay.in');
  });

  it('handles leading Indian initials like R.K. Misra', () => {
    const patterns = generateEmailPatterns('R.K. Misra', 'yulu.bike');
    const addresses = patterns.map((p) => p.address);
    expect(addresses).toContain('misra@yulu.bike');
    expect(addresses).toContain('rk.misra@yulu.bike');
    expect(addresses).toContain('r.misra@yulu.bike');
  });

  it('handles trailing Indian initials like Rishikesh S.R. and Ramanathan RV', () => {
    const p1 = generateEmailPatterns('Rishikesh S.R.', 'rapido.bike').map((p) => p.address);
    expect(p1[0]).toBe('rishikesh@rapido.bike');
    expect(p1).toContain('rishikesh.sr@rapido.bike');

    const p2 = generateEmailPatterns('Ramanathan RV', 'juspay.in').map((p) => p.address);
    expect(p2[0]).toBe('ramanathan@juspay.in');
    expect(p2).toContain('ramanathan.rv@juspay.in');
  });

  it('normalizes domain strings from URLs', () => {
    expect(extractDomain('https://www.Sarvam.ai/team')).toBe('sarvam.ai');
  });
});
