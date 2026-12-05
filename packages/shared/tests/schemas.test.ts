import { describe, expect, it } from 'vitest';
import { FactInputSchema, GenerateDraftsSchema, ProfileAnswersSchema } from '../src/schemas.js';

describe('shared schemas', () => {
  it('validates fact input with defaults', () => {
    const parsed = FactInputSchema.parse({ kind: 'skill', value: 'TypeScript' });
    expect(parsed.source).toBe('answer');
    expect(parsed.weight).toBe(1);
  });

  it('rejects empty draft founderIds', () => {
    expect(() => GenerateDraftsSchema.parse({ founderIds: [] })).toThrow();
  });

  it('accepts empty strings for optional urls in profile answers', () => {
    const parsed = ProfileAnswersSchema.parse({
      college: 'IIIT-DM Kurnool',
      githubUrl: '',
    });
    expect(parsed.college).toBe('IIIT-DM Kurnool');
  });
});
