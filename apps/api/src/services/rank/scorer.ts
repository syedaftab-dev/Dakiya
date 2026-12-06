import type { FactInput, MatchBreakdown } from '@dakiya/shared';

export interface RankableStartup {
  id: string;
  name: string;
  oneLiner: string;
  sector: string[];
  stage: string;
  hqCity: string;
  teamSizeBand: string | null;
  techTags: string[];
  hiringSignal: string | null;
  verifiedAt: string;
}

export interface RankableFounder {
  id: string;
  startupId: string;
  name: string;
  role: string;
  college: string | null;
  prevCompanies: string[] | null;
  hometown: string | null;
  city: string | null;
  bio: string | null;
}

export interface RankedFounderResult {
  founderId: string;
  startupId: string;
  score: number;
  rank: number;
  breakdown: MatchBreakdown;
  reasons: string[];
  replyLikelihood: 'high' | 'medium' | 'exploratory';
}

export const RANK_WEIGHTS = {
  sector: 0.3,
  background: 0.25,
  skills: 0.2,
  stage: 0.15,
  interests: 0.1,
} as const;
const WEIGHTS = RANK_WEIGHTS;

const ALUMNI_FAMILIES: Array<{ family: string; aliases: RegExp }> = [
  { family: 'IIT', aliases: /\b(iit|indian institute of technology)\b/i },
  { family: 'IIIT', aliases: /\b(iiit|iiit-dm|iiitdm|international institute of information technology)\b/i },
  { family: 'NIT', aliases: /\b(nit|national institute of technology)\b/i },
  { family: 'BITS', aliases: /\b(bits|birla institute of technology and science)\b/i },
  { family: 'VIT', aliases: /\b(vit|vellore institute of technology)\b/i },
  { family: 'IIM', aliases: /\b(iim|indian institute of management)\b/i },
  { family: 'IISc', aliases: /\b(iisc|indian institute of science)\b/i },
  { family: 'DTU', aliases: /\b(dtu|dce|delhi technological university)\b/i },
  { family: 'NSUT', aliases: /\b(nsut|nsit|netaji subhas)\b/i },
];

function normalizeToken(val: string): string {
  return val
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCity(city: string | null | undefined): string {
  if (!city) return '';
  const c = normalizeToken(city);
  if (c === 'bangalore') return 'bengaluru';
  if (c === 'gurgaon') return 'gurugram';
  if (c === 'new delhi') return 'delhi';
  if (c === 'bombay') return 'mumbai';
  if (c === 'madras') return 'chennai';
  return c;
}

export function detectAlumniFamily(college: string | null | undefined): string | null {
  if (!college) return null;
  for (const entry of ALUMNI_FAMILIES) {
    if (entry.aliases.test(college)) return entry.family;
  }
  return null;
}

function tokenizeWords(text: string): string[] {
  return normalizeToken(text)
    .split(/[\s,/|+-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function jaccardAndOverlap(aTokens: string[], bTokens: string[]): { score: number; matched: string[] } {
  if (aTokens.length === 0 || bTokens.length === 0) {
    return { score: 0, matched: [] };
  }
  const setA = new Set(aTokens.map(normalizeToken));
  const setB = new Set(bTokens.map(normalizeToken));
  const matched: string[] = [];
  for (const item of setA) {
    if (setB.has(item)) {
      matched.push(item);
      continue;
    }
    for (const b of setB) {
      if (item.length >= 3 && b.length >= 3 && (item.includes(b) || b.includes(item))) {
        matched.push(b);
        break;
      }
    }
  }
  const unionSize = new Set([...setA, ...setB]).size;
  if (unionSize === 0) return { score: 0, matched: [] };
  const coverage = matched.length / Math.min(setA.size, setB.size);
  const jaccard = matched.length / unionSize;
  return {
    score: Math.min(1, 0.7 * coverage + 0.3 * jaccard),
    matched: Array.from(new Set(matched)),
  };
}

function buildTechTagIdf(startups: RankableStartup[]): Map<string, number> {
  const df = new Map<string, number>();
  const n = Math.max(1, startups.length);
  for (const s of startups) {
    const unique = new Set(s.techTags.map(normalizeToken));
    for (const tag of unique) {
      df.set(tag, (df.get(tag) ?? 0) + 1);
    }
  }
  const idf = new Map<string, number>();
  for (const [tag, count] of df.entries()) {
    idf.set(tag, Math.log(1 + (n - count + 0.5) / (count + 0.5)));
  }
  return idf;
}

function scoreSectorFit(
  facts: FactInput[],
  startup: RankableStartup
): { value: number; reasons: string[] } {
  const userSectorTokens = facts
    .filter((f) => f.kind === 'domain' || f.kind === 'interest' || f.kind === 'project')
    .flatMap((f) => tokenizeWords(f.value));

  const startupSectorTokens = [
    ...startup.sector.flatMap(tokenizeWords),
    ...tokenizeWords(startup.oneLiner),
  ];

  const { score, matched } = jaccardAndOverlap(userSectorTokens, startupSectorTokens);
  const reasons: string[] = [];
  if (matched.length > 0) {
    const sectorLabel = startup.sector[0] ?? 'their domain';
    reasons.push(`Matches your interest in ${sectorLabel} (${matched.slice(0, 2).join(', ')})`);
  }
  return { value: score, reasons };
}

function scoreSharedBackground(
  facts: FactInput[],
  founder: RankableFounder,
  startup: RankableStartup
): { value: number; reasons: string[] } {
  const reasons: string[] = [];
  let value = 0;

  const userColleges = facts.filter((f) => f.kind === 'college').map((f) => f.value);
  const userCities = facts
    .filter((f) => f.kind === 'city' || f.kind === 'hometown')
    .map((f) => normalizeCity(f.value));
  const userCompanies = facts
    .filter((f) => f.kind === 'company')
    .map((f) => normalizeToken(f.value));

  // 1. College / alumni network
  if (founder.college) {
    const founderCollegeNorm = normalizeToken(founder.college);
    const founderFamily = detectAlumniFamily(founder.college);
    let collegeScore = 0;

    for (const uc of userColleges) {
      const ucNorm = normalizeToken(uc);
      if (ucNorm === founderCollegeNorm || founderCollegeNorm.includes(ucNorm) || ucNorm.includes(founderCollegeNorm)) {
        collegeScore = 0.65;
        reasons.push(`Both from ${founder.college}`);
        break;
      }
      const userFamily = detectAlumniFamily(uc);
      if (userFamily && founderFamily && userFamily === founderFamily) {
        collegeScore = Math.max(collegeScore, 0.38);
        reasons.push(`Fellow ${founderFamily} alum (${founder.college})`);
      }
    }
    value += collegeScore;
  }

  // 2. Ex-employer overlap
  if (founder.prevCompanies && founder.prevCompanies.length > 0 && userCompanies.length > 0) {
    for (const prev of founder.prevCompanies) {
      const prevNorm = normalizeToken(prev);
      if (userCompanies.some((uc) => uc === prevNorm || prevNorm.includes(uc) || uc.includes(prevNorm))) {
        value += 0.45;
        reasons.push(`Both worked at ${prev}`);
        break;
      }
    }
  }

  // 3. Hometown / city overlap
  const founderCities = [normalizeCity(founder.hometown), normalizeCity(founder.city), normalizeCity(startup.hqCity)].filter(Boolean);
  for (const uc of userCities) {
    if (founderCities.includes(uc)) {
      const displayCity = founder.hometown && normalizeCity(founder.hometown) === uc
        ? founder.hometown
        : startup.hqCity;
      value += 0.25;
      reasons.push(`Shared city connection (${displayCity})`);
      break;
    }
  }

  return { value: Math.min(1, value), reasons };
}

function scoreSkillOverlap(
  facts: FactInput[],
  startup: RankableStartup,
  idf: Map<string, number>
): { value: number; reasons: string[] } {
  const userSkills = new Set(
    facts
      .filter((f) => f.kind === 'skill' || f.kind === 'project')
      .flatMap((f) => tokenizeWords(f.value))
  );
  const startupTags = startup.techTags;
  if (startupTags.length === 0 || userSkills.size === 0) {
    return { value: 0, reasons: [] };
  }

  let matchedWeight = 0;
  let totalWeight = 0;
  const matchedTags: string[] = [];

  for (const tag of startupTags) {
    const norm = normalizeToken(tag);
    const w = idf.get(norm) ?? 1;
    totalWeight += w;
    if (userSkills.has(norm) || Array.from(userSkills).some((us) => us.length >= 3 && (norm.includes(us) || us.includes(norm)))) {
      matchedWeight += w;
      matchedTags.push(tag);
    }
  }

  const value = totalWeight > 0 ? Math.min(1, (matchedWeight / totalWeight) * 1.25) : 0;
  const reasons: string[] = [];
  if (matchedTags.length > 0) {
    const projectFact = facts.find(
      (f) =>
        f.kind === 'project' &&
        matchedTags.some((t) => f.value.toLowerCase().includes(t.toLowerCase()))
    );
    if (projectFact) {
      const projectName = projectFact.value.split('(')[0]?.trim() ?? projectFact.value;
      reasons.push(`Uses ${matchedTags.slice(0, 2).join(', ')} like your ${projectName} project`);
    } else {
      reasons.push(`Tech overlap: ${matchedTags.slice(0, 3).join(', ')}`);
    }
  }

  return { value, reasons };
}

function scoreStageRoleFit(
  startup: RankableStartup,
  founder: RankableFounder
): { value: number; reasons: string[] } {
  let value = 0.25;
  const reasons: string[] = [];
  const stageLower = startup.stage.toLowerCase();

  if (['seed', 'pre-seed', 'series a'].some((s) => stageLower.includes(s))) {
    value += 0.35;
  } else if (stageLower.includes('series b')) {
    value += 0.2;
  }

  if (startup.hiringSignal) {
    value += 0.35;
    reasons.push(`Hiring signal: ${startup.hiringSignal}`);
  }

  if (/\b(cto|engineering|product|founder|co-founder)\b/i.test(founder.role)) {
    value += 0.1;
  }

  return { value: Math.min(1, value), reasons };
}

function scoreInterestOverlap(
  facts: FactInput[],
  startup: RankableStartup,
  founder: RankableFounder
): { value: number; reasons: string[] } {
  const interests = facts
    .filter((f) => f.kind === 'interest' || f.kind === 'project')
    .flatMap((f) => tokenizeWords(f.value));

  const targetText = [startup.oneLiner, founder.bio ?? '', ...startup.sector].join(' ');
  const { score, matched } = jaccardAndOverlap(interests, tokenizeWords(targetText));
  const reasons: string[] = [];
  if (matched.length > 0) {
    reasons.push(`Aligned with your focus on ${matched.slice(0, 2).join(', ')}`);
  }
  return { value: score, reasons };
}

export function rankFounders(
  facts: FactInput[],
  founders: RankableFounder[],
  startups: RankableStartup[]
): RankedFounderResult[] {
  const startupById = new Map(startups.map((s) => [s.id, s]));
  const idf = buildTechTagIdf(startups);

  const rawResults = founders
    .map((founder) => {
      const startup = startupById.get(founder.startupId);
      if (!startup) return null;

      const sector = scoreSectorFit(facts, startup);
      const background = scoreSharedBackground(facts, founder, startup);
      const skills = scoreSkillOverlap(facts, startup, idf);
      const stage = scoreStageRoleFit(startup, founder);
      const interests = scoreInterestOverlap(facts, startup, founder);

      const breakdown: MatchBreakdown = {
        sector: Number(sector.value.toFixed(3)),
        background: Number(background.value.toFixed(3)),
        skills: Number(skills.value.toFixed(3)),
        stage: Number(stage.value.toFixed(3)),
        interests: Number(interests.value.toFixed(3)),
      };

      const score = Number(
        (
          WEIGHTS.sector * breakdown.sector +
          WEIGHTS.background * breakdown.background +
          WEIGHTS.skills * breakdown.skills +
          WEIGHTS.stage * breakdown.stage +
          WEIGHTS.interests * breakdown.interests
        ).toFixed(4)
      );

      // Sort reasons by component contribution (weight * value)
      const weightedReasons: Array<{ weightScore: number; text: string }> = [
        ...background.reasons.map((text) => ({ weightScore: WEIGHTS.background * breakdown.background, text })),
        ...skills.reasons.map((text) => ({ weightScore: WEIGHTS.skills * breakdown.skills, text })),
        ...sector.reasons.map((text) => ({ weightScore: WEIGHTS.sector * breakdown.sector, text })),
        ...stage.reasons.map((text) => ({ weightScore: WEIGHTS.stage * breakdown.stage, text })),
        ...interests.reasons.map((text) => ({ weightScore: WEIGHTS.interests * breakdown.interests, text })),
      ].sort((a, b) => b.weightScore - a.weightScore);

      const reasons = Array.from(new Set(weightedReasons.map((r) => r.text))).slice(0, 2);
      if (reasons.length === 0) {
        reasons.push(`${startup.stage} ${startup.sector[0] ?? 'startup'} in ${startup.hqCity}`);
      }

      const replyLikelihood: RankedFounderResult['replyLikelihood'] =
        breakdown.background >= 0.35 || (score >= 0.52 && Boolean(startup.hiringSignal))
          ? 'high'
          : score >= 0.32
            ? 'medium'
            : 'exploratory';

      return {
        founderId: founder.id,
        startupId: startup.id,
        score,
        breakdown,
        reasons,
        replyLikelihood,
        hasHiringSignal: Boolean(startup.hiringSignal),
        verifiedAt: startup.verifiedAt,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  rawResults.sort((a, b) => {
    if (Math.abs(b.score - a.score) > 0.0001) return b.score - a.score;
    if (a.hasHiringSignal !== b.hasHiringSignal) return a.hasHiringSignal ? -1 : 1;
    return b.verifiedAt.localeCompare(a.verifiedAt);
  });

  return rawResults.map((item, idx) => ({
    founderId: item.founderId,
    startupId: item.startupId,
    score: item.score,
    rank: idx + 1,
    breakdown: item.breakdown,
    reasons: item.reasons,
    replyLikelihood: item.replyLikelihood,
  }));
}
