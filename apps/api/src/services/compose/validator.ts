import type { ClaimEntry, Fact, LintResult } from '@dakiya/shared';

export interface GroundingContext {
  userName: string;
  userFacts: Array<Pick<Fact, 'id' | 'kind' | 'value' | 'source'>>;
  founder: {
    name: string;
    role: string;
    college: string | null;
    prevCompanies: string[] | null;
    hometown: string | null;
    city: string | null;
    bio: string | null;
  };
  startup: {
    name: string;
    website: string;
    oneLiner: string;
    sector: string[];
    stage: string;
    hqCity: string;
    techTags: string[];
    hiringSignal: string | null;
    foundedYear?: number | null;
  };
}

const BANNED_PHRASES = [
  'i hope this email finds you well',
  'hope this finds you well',
  'hope you are doing well',
  'passionate',
  'synergy',
  'synergies',
  'rockstar',
  'ninja',
  'visionary',
  'world-class',
  'internship please',
  'please give me an internship',
  'great meeting you',
  'nice meeting you',
  'as we discussed',
];

const SAFE_SENTENCE_STARTERS = new Set([
  'hi',
  'hello',
  'dear',
  'hey',
  'best',
  'thanks',
  'thank',
  'regards',
  'warmly',
  'cheers',
  'sincerely',
  'i',
  "i'm",
  'im',
  'my',
  'we',
  'our',
  'you',
  'your',
  'their',
  'it',
  'this',
  'that',
  'these',
  'those',
  'if',
  'when',
  'while',
  'since',
  'after',
  'before',
  'for',
  'from',
  'with',
  'would',
  'could',
  'can',
  'should',
  'happy',
  'quick',
  'saw',
  'noticed',
  'building',
  'built',
  'working',
  'following',
  'fellow',
  'both',
  'earlier',
  'recently',
  'currently',
  'no',
  'one',
  'also',
  'what',
  'open',
  'based',
  'bumping',
  'last',
  'wishing',
  'seeing',
  'reading',
  'looking',
  'shipping',
  'writing',
  'sending',
  'sharing',
  'exploring',
  'having',
  'being',
  'wanted',
  'hope',
  'please',
  'feel',
  'let',
  'here',
  'there',
]);

const SAFE_COMMON_TOKENS = new Set([
  '15-min',
  '15-minute',
  '10-min',
  '10-minute',
  '1-pager',
  'one-pager',
  '1',
  '2',
  '10',
  '15',
]);

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9.+#/-]+/g, ' ').trim();
}

export function splitIntoSentences(body: string): string[] {
  const lines = body
    .split(/\r?\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sentences: string[] = [];
  for (const line of lines) {
    // Keep greeting & sign-off lines intact; split prose lines on sentence punctuation
    if (/^(hi|hello|dear|hey|best|thanks|regards|warmly|cheers|sincerely)\b/i.test(line) && line.length < 45) {
      sentences.push(line);
      continue;
    }
    const parts = line.split(/(?<=[.!?])\s+(?=[A-Z0-9])/).map((p) => p.trim()).filter(Boolean);
    sentences.push(...parts);
  }
  return sentences;
}

function buildAllowedCorpus(ctx: GroundingContext): {
  fullText: string;
  urls: Set<string>;
  factEntries: Array<{ id: string; value: string; norm: string }>;
  founderStrings: string[];
} {
  const factEntries = ctx.userFacts.map((f) => ({
    id: f.id,
    value: f.value,
    norm: normalize(f.value),
  }));

  const founderStrings = [
    ctx.founder.name,
    ctx.founder.role,
    ctx.founder.college ?? '',
    ...(ctx.founder.prevCompanies ?? []),
    ctx.founder.hometown ?? '',
    ctx.founder.city ?? '',
    ctx.founder.bio ?? '',
    ctx.startup.name,
    ctx.startup.website,
    ctx.startup.oneLiner,
    ...ctx.startup.sector,
    ctx.startup.stage,
    ctx.startup.hqCity,
    ...ctx.startup.techTags,
    ctx.startup.hiringSignal ?? '',
    ctx.startup.foundedYear ? String(ctx.startup.foundedYear) : '',
  ].filter(Boolean);

  const combined = [
    ctx.userName,
    ...factEntries.map((f) => f.value),
    ...founderStrings,
  ].join(' \n ');

  const urls = new Set<string>();
  for (const match of combined.match(/https?:\/\/[^\s)>,]+/gi) ?? []) {
    urls.add(match.replace(/[.,;]+$/, '').toLowerCase());
  }

  return {
    fullText: normalize(combined),
    urls,
    factEntries,
    founderStrings,
  };
}

function extractCandidateClaims(sentence: string): {
  entities: string[];
  numbers: string[];
  urls: string[];
} {
  const urls = (sentence.match(/https?:\/\/[^\s)>,]+/gi) ?? []).map((u) =>
    u.replace(/[.,;]+$/, '').toLowerCase()
  );

  // Strip URLs before scanning capitalized tokens and numbers
  const withoutUrls = sentence.replace(/https?:\/\/[^\s)>,]+/gi, ' ');

  const entities: string[] = [];
  // Multi-word capitalized phrases, acronyms (IIT, LLM, RAG, API), or capitalized words
  const capMatches =
    withoutUrls.match(/\b(?:[A-Z]{2,}[A-Za-z0-9-]*|[A-Z][a-zA-Z0-9+#.-]*(?:\s+[A-Z][a-zA-Z0-9+#.-]*)*)\b/g) ??
    [];

  for (const raw of capMatches) {
    const clean = raw.replace(/[.,!?:;]+$/, '').trim();
    if (!clean) continue;
    const words = clean.split(/\s+/);
    const firstLower = words[0]?.toLowerCase() ?? '';
    if (words.length === 1 && SAFE_SENTENCE_STARTERS.has(firstLower)) {
      continue;
    }
    if (words.length > 1 && SAFE_SENTENCE_STARTERS.has(firstLower)) {
      const rest = words.slice(1).join(' ');
      if (rest) entities.push(rest);
      continue;
    }
    entities.push(clean);
  }

  // Numbers (standalone percentages, counts, years, metrics like 40%, 10x, 2026, 300ms)
  const numMatches =
    withoutUrls.match(/\b\d+(?:\.\d+)?(?:%|x|k|m|ms|s)?(?=\s|[.,!?;:)]|$)/gi) ?? [];
  const numbers = numMatches.filter((n) => {
    const lower = n.toLowerCase();
    if (SAFE_COMMON_TOKENS.has(lower)) return false;
    // Ignore "15" in "15-min" or "1" in "1-pager"
    if (new RegExp(`\\b${n}-(?:min|minute|pager)\\b`, 'i').test(withoutUrls)) return false;
    return true;
  });

  return {
    entities: Array.from(new Set(entities)),
    numbers: Array.from(new Set(numbers)),
    urls: Array.from(new Set(urls)),
  };
}

function tokenAllowed(token: string, corpusText: string): boolean {
  const norm = normalize(token);
  if (!norm) return true;
  if (corpusText.includes(norm)) return true;
  // Also check individual words of a multi-word entity if at least all significant words appear
  const parts = norm.split(' ').filter((p) => p.length >= 2);
  if (parts.length > 1 && parts.every((p) => corpusText.includes(p))) {
    return true;
  }
  return false;
}

export function validateAndGroundEmail(
  subject: string,
  body: string,
  ctx: GroundingContext
): { claims: ClaimEntry[]; lint: LintResult } {
  const corpus = buildAllowedCorpus(ctx);
  const sentences = splitIntoSentences(body);
  const claims: ClaimEntry[] = [];
  const ungroundedSentences: LintResult['ungroundedSentences'] = [];

  sentences.forEach((sentence, idx) => {
    const sentenceNorm = normalize(sentence);
    const matchedFactIds: string[] = [];

    for (const fact of corpus.factEntries) {
      if (!fact.norm) continue;
      // Match whole fact or main project name before "(url)"
      const baseFact = normalize(fact.value.split('(')[0] ?? fact.value);
      if (
        (fact.norm.length >= 2 && sentenceNorm.includes(fact.norm)) ||
        (baseFact.length >= 3 && sentenceNorm.includes(baseFact))
      ) {
        matchedFactIds.push(fact.id);
      }
    }

    let matchedFounderFact: string | null = null;
    for (const fs of corpus.founderStrings) {
      const fsNorm = normalize(fs);
      if (fsNorm.length >= 3 && sentenceNorm.includes(fsNorm)) {
        matchedFounderFact = fs;
        break;
      }
    }

    const { entities, numbers, urls } = extractCandidateClaims(sentence);
    const ungroundedTokens: string[] = [];

    for (const url of urls) {
      const allowed = Array.from(corpus.urls).some(
        (u) => u === url || u.includes(url) || url.includes(u)
      );
      if (!allowed) {
        ungroundedTokens.push(url);
      }
    }

    for (const entity of entities) {
      if (!tokenAllowed(entity, corpus.fullText)) {
        ungroundedTokens.push(entity);
      }
    }

    for (const num of numbers) {
      if (!corpus.fullText.includes(num.toLowerCase())) {
        ungroundedTokens.push(num);
      }
    }

    const grounded = ungroundedTokens.length === 0;
    if (!grounded) {
      ungroundedSentences.push({
        sentenceIdx: idx,
        sentence,
        ungroundedTokens,
      });
    }

    claims.push({
      sentenceIdx: idx,
      sentence,
      phrase: matchedFactIds.length > 0 || matchedFounderFact ? sentence : null,
      factIds: matchedFactIds,
      founderFact: matchedFounderFact,
      grounded,
      reason: grounded
        ? matchedFactIds.length > 0
          ? 'Grounded in your profile facts'
          : matchedFounderFact
            ? 'Grounded in verified startup/founder profile'
            : null
        : `Not in your profile or theirs: ${ungroundedTokens.join(', ')}`,
    });
  });

  // Also check subject for ungrounded entities/numbers/urls
  const subjectClaims = extractCandidateClaims(subject);
  const subjectUngrounded: string[] = [];
  for (const u of subjectClaims.urls) {
    if (!Array.from(corpus.urls).some((cu) => cu === u || cu.includes(u))) {
      subjectUngrounded.push(u);
    }
  }
  for (const e of subjectClaims.entities) {
    if (!tokenAllowed(e, corpus.fullText)) {
      subjectUngrounded.push(e);
    }
  }
  for (const n of subjectClaims.numbers) {
    if (!corpus.fullText.includes(n.toLowerCase())) {
      subjectUngrounded.push(n);
    }
  }

  const combinedTextLower = `${subject}\n${body}`.toLowerCase();
  const bannedPhrases = BANNED_PHRASES.filter((phrase) => combinedTextLower.includes(phrase));

  const words = body.trim().split(/\s+/).filter(Boolean);
  const subjectWords = subject.trim().split(/\s+/).filter(Boolean);
  const askCount = (body.match(/\?/g) ?? []).length;

  const errors: string[] = [];
  const warnings: string[] = [];

  if (ungroundedSentences.length > 0) {
    errors.push(
      `${ungroundedSentences.length} sentence(s) contain claims not found in your profile or the founder's verified record.`
    );
  }
  if (subjectUngrounded.length > 0) {
    errors.push(`Subject contains unverified token(s): ${subjectUngrounded.join(', ')}`);
  }
  if (bannedPhrases.length > 0) {
    errors.push(`Remove generic or banned phrases: ${bannedPhrases.join(', ')}`);
  }
  if (words.length > 130) {
    errors.push(`Email is ${words.length} words (hard cap 130; target <= 110).`);
  } else if (words.length > 110) {
    warnings.push(`Email is ${words.length} words (recommended <= 110).`);
  }
  if (subjectWords.length > 8) {
    warnings.push(`Subject is ${subjectWords.length} words (recommended <= 8).`);
  }
  if (askCount === 0) {
    warnings.push('No clear question/ask detected.');
  } else if (askCount > 1) {
    warnings.push(`Found ${askCount} questions; stick to 1 clear ask.`);
  }

  return {
    claims,
    lint: {
      wordCount: words.length,
      subjectWordCount: subjectWords.length,
      askCount,
      bannedPhrases,
      ungroundedSentences,
      errors,
      warnings,
      ok: errors.length === 0,
    },
  };
}
