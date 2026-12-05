import {
  pgTable,
  uuid,
  text,
  boolean,
  timestamp,
  jsonb,
  real,
  integer,
  date,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type { ClaimEntry, LintResult, MatchBreakdown, ParsedCV } from '@dakiya/shared';

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  pwHash: text('pw_hash').notNull(),
  name: text('name').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  rawText: text('raw_text').default('').notNull(),
  cvFilename: text('cv_filename'),
  parsed: jsonb('parsed').$type<ParsedCV>().notNull(),
  confirmed: boolean('confirmed').default(false).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const facts = pgTable('facts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  value: text('value').notNull(),
  source: text('source').notNull(),
  weight: real('weight').default(1).notNull(),
});

export const startups = pgTable('startups', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  website: text('website').notNull(),
  domain: text('domain').notNull(),
  oneLiner: text('one_liner').notNull(),
  sector: text('sector').array().notNull(),
  stage: text('stage').notNull(),
  hqCity: text('hq_city').notNull(),
  foundedYear: integer('founded_year'),
  teamSizeBand: text('team_size_band'),
  techTags: text('tech_tags').array().notNull(),
  hiringSignal: text('hiring_signal'),
  rubricScore: integer('rubric_score').default(8).notNull(),
  sourceUrl: text('source_url').notNull(),
  verifiedAt: date('verified_at').notNull(),
});

export const founders = pgTable('founders', {
  id: uuid('id').defaultRandom().primaryKey(),
  startupId: uuid('startup_id')
    .notNull()
    .references(() => startups.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  role: text('role').notNull(),
  college: text('college'),
  prevCompanies: text('prev_companies').array(),
  hometown: text('hometown'),
  city: text('city'),
  linkedinUrl: text('linkedin_url'),
  twitterUrl: text('twitter_url'),
  bio: text('bio'),
  sourceUrl: text('source_url').notNull(),
});

export const emailCandidates = pgTable('email_candidates', {
  id: uuid('id').defaultRandom().primaryKey(),
  founderId: uuid('founder_id')
    .notNull()
    .references(() => founders.id, { onDelete: 'cascade' }),
  address: text('address').notNull(),
  pattern: text('pattern').notNull(),
  status: text('status').notNull(),
  mxOk: boolean('mx_ok').default(false).notNull(),
  catchAll: boolean('catch_all'),
  checkedAt: timestamp('checked_at', { withTimezone: true }).defaultNow().notNull(),
  notes: text('notes'),
});

export const matches = pgTable(
  'matches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    founderId: uuid('founder_id')
      .notNull()
      .references(() => founders.id, { onDelete: 'cascade' }),
    score: real('score').notNull(),
    rank: integer('rank').notNull(),
    breakdown: jsonb('breakdown').$type<MatchBreakdown>().notNull(),
    reasons: text('reasons').array().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('matches_user_founder_idx').on(table.userId, table.founderId)]
);

export const drafts = pgTable('drafts', {
  id: uuid('id').defaultRandom().primaryKey(),
  matchId: uuid('match_id')
    .notNull()
    .references(() => matches.id, { onDelete: 'cascade' }),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  tone: text('tone').default('warm').notNull(),
  ask: text('ask').default('call').notNull(),
  claims: jsonb('claims').$type<ClaimEntry[]>().notNull(),
  status: text('status').default('draft').notNull(),
  lint: jsonb('lint').$type<LintResult>().notNull(),
  nextFollowUpAt: timestamp('next_follow_up_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const events = pgTable('events', {
  id: uuid('id').defaultRandom().primaryKey(),
  draftId: uuid('draft_id')
    .notNull()
    .references(() => drafts.id, { onDelete: 'cascade' }),
  type: text('type').notNull(),
  note: text('note'),
  at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
});
