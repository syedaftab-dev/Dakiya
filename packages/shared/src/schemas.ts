import { z } from 'zod';

export const FactKindSchema = z.enum([
  'college',
  'city',
  'hometown',
  'company',
  'skill',
  'project',
  'interest',
  'domain',
]);
export type FactKind = z.infer<typeof FactKindSchema>;

export const FactSourceSchema = z.enum(['cv', 'answer']);
export type FactSource = z.infer<typeof FactSourceSchema>;

export const FactInputSchema = z.object({
  id: z.string().uuid().optional(),
  kind: FactKindSchema,
  value: z.string().trim().min(1).max(200),
  source: FactSourceSchema.default('answer'),
  weight: z.number().min(0.1).max(5).default(1),
});
export type FactInput = z.infer<typeof FactInputSchema>;

export const FactSchema = FactInputSchema.extend({
  id: z.string().uuid(),
  userId: z.string().uuid(),
});
export type Fact = z.infer<typeof FactSchema>;

export const ParsedCVSchema = z.object({
  education: z.array(z.string()).default([]),
  experience: z.array(z.string()).default([]),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string().nullable().default(null),
      url: z.string().nullable().default(null),
      tech: z.array(z.string()).default([]),
    })
  ).default([]),
  skills: z.array(z.string()).default([]),
  interests: z.array(z.string()).default([]),
  hometown: z.string().nullable().default(null),
  college: z.string().nullable().default(null),
  graduation_year: z.number().int().nullable().default(null),
  links: z.record(z.string(), z.string()).default({}),
});
export type ParsedCV = z.infer<typeof ParsedCVSchema>;

export const SignupSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(128),
});

export const LoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const ProfileAnswersSchema = z.object({
  college: z.string().trim().max(160).nullable().optional(),
  graduationYear: z.number().int().min(1980).max(2035).nullable().optional(),
  hometown: z.string().trim().max(120).nullable().optional(),
  currentCity: z.string().trim().max(120).nullable().optional(),
  interests: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  githubUrl: z.string().trim().url().max(250).nullable().optional().or(z.literal('')),
  portfolioUrl: z.string().trim().url().max(250).nullable().optional().or(z.literal('')),
  confirm: z.boolean().optional(),
});
export type ProfileAnswers = z.infer<typeof ProfileAnswersSchema>;

export const PatchFactsSchema = z.object({
  facts: z.array(FactInputSchema).max(100),
  confirmed: z.boolean().optional(),
});

export const DraftToneSchema = z.enum(['warm', 'direct', 'formal']);
export type DraftTone = z.infer<typeof DraftToneSchema>;

export const DraftAskSchema = z.enum(['call', 'feedback', 'intro']);
export type DraftAsk = z.infer<typeof DraftAskSchema>;

export const DraftStatusSchema = z.enum([
  'draft',
  'approved',
  'test_sent',
  'sent',
  'replied',
  'call_booked',
  'closed',
  'no_reply',
]);
export type DraftStatus = z.infer<typeof DraftStatusSchema>;

export const EmailCandidateStatusSchema = z.enum([
  'unverified',
  'domain_ok',
  'catch_all',
  'risky',
  'invalid',
]);
export type EmailCandidateStatus = z.infer<typeof EmailCandidateStatusSchema>;

export const ClaimEntrySchema = z.object({
  sentenceIdx: z.number().int().min(0),
  sentence: z.string(),
  phrase: z.string().nullable().default(null),
  factIds: z.array(z.string()),
  founderFact: z.string().nullable().default(null),
  grounded: z.boolean(),
  reason: z.string().nullable().default(null),
});
export type ClaimEntry = z.infer<typeof ClaimEntrySchema>;

export const LintResultSchema = z.object({
  wordCount: z.number().int().min(0),
  subjectWordCount: z.number().int().min(0),
  askCount: z.number().int().min(0),
  bannedPhrases: z.array(z.string()),
  ungroundedSentences: z.array(
    z.object({
      sentenceIdx: z.number().int(),
      sentence: z.string(),
      ungroundedTokens: z.array(z.string()),
    })
  ),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  ok: z.boolean(),
});
export type LintResult = z.infer<typeof LintResultSchema>;

export const GenerateDraftsSchema = z.object({
  founderIds: z.array(z.string().uuid()).min(1).max(25),
  tone: DraftToneSchema.default('warm'),
  ask: DraftAskSchema.default('call'),
  useOllama: z.boolean().default(false),
});

export const UpdateDraftSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(4000),
});

export const UpdateDraftStatusSchema = z.object({
  status: DraftStatusSchema,
  note: z.string().trim().max(500).optional(),
  nextFollowUpAt: z.string().datetime().nullable().optional(),
});

export const MatchBreakdownSchema = z.object({
  sector: z.number().min(0).max(1),
  background: z.number().min(0).max(1),
  skills: z.number().min(0).max(1),
  stage: z.number().min(0).max(1),
  interests: z.number().min(0).max(1),
});
export type MatchBreakdown = z.infer<typeof MatchBreakdownSchema>;

export const PeopleFilterSchema = z.object({
  sector: z.string().trim().optional(),
  stage: z.string().trim().optional(),
  city: z.string().trim().optional(),
  hiring: z.enum(['all', 'yes']).optional(),
  q: z.string().trim().optional(),
  cursor: z.coerce.number().int().min(0).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
