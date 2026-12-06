import type { ClaimEntry, DraftAsk, DraftTone, LintResult } from '@dakiya/shared';
import { detectAlumniFamily, normalizeCity } from '../rank/scorer.js';
import { validateAndGroundEmail, type GroundingContext } from './validator.js';

export interface ComposedEmail {
  subject: string;
  body: string;
  claims: ClaimEntry[];
  lint: LintResult;
  followUps: Array<{
    day: 5 | 12;
    subject: string;
    body: string;
  }>;
  usedOllama: boolean;
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

function pickOpener(ctx: GroundingContext): { subjectTag: string; line: string } {
  const userColleges = ctx.userFacts.filter((f) => f.kind === 'college');
  const userCompanies = ctx.userFacts.filter((f) => f.kind === 'company');
  const userCities = ctx.userFacts.filter((f) => f.kind === 'city' || f.kind === 'hometown');
  const userSkills = ctx.userFacts.filter((f) => f.kind === 'skill');

  // 1. Exact college or alumni family
  if (ctx.founder.college && userColleges.length > 0) {
    const fc = ctx.founder.college;
    const fcFamily = detectAlumniFamily(fc);
    for (const uc of userColleges) {
      if (uc.value.toLowerCase() === fc.toLowerCase()) {
        return {
          subjectTag: uc.value,
          line: `Fellow ${uc.value} alum here — seeing your work at ${ctx.startup.name} caught my eye.`,
        };
      }
      const uFamily = detectAlumniFamily(uc.value);
      if (uFamily && fcFamily && uFamily === fcFamily) {
        return {
          subjectTag: `${uFamily} + ${ctx.startup.name}`,
          line: `I'm at ${uc.value} and noticed your ${fc} roots while reading about ${ctx.startup.name}.`,
        };
      }
    }
  }

  // 2. Shared ex-company
  if (ctx.founder.prevCompanies?.length && userCompanies.length > 0) {
    for (const prev of ctx.founder.prevCompanies) {
      const match = userCompanies.find(
        (c) =>
          c.value.toLowerCase() === prev.toLowerCase() ||
          prev.toLowerCase().includes(c.value.toLowerCase())
      );
      if (match) {
        return {
          subjectTag: `Ex-${prev}`,
          line: `I previously worked at ${match.value} and have been following what you're building at ${ctx.startup.name}.`,
        };
      }
    }
  }

  // 3. Shared city
  const targetCities = [
    normalizeCity(ctx.founder.hometown),
    normalizeCity(ctx.founder.city),
    normalizeCity(ctx.startup.hqCity),
  ].filter(Boolean);
  for (const uc of userCities) {
    if (targetCities.includes(normalizeCity(uc.value))) {
      return {
        subjectTag: `${ctx.startup.hqCity} + ${ctx.startup.name}`,
        line: `Based out of ${uc.value} and following ${ctx.startup.name}'s work in ${ctx.startup.hqCity}.`,
      };
    }
  }

  // 4. Tech stack overlap
  const overlappingSkill = userSkills.find((s) =>
    ctx.startup.techTags.some((t) => t.toLowerCase() === s.value.toLowerCase())
  );
  if (overlappingSkill) {
    return {
      subjectTag: `${overlappingSkill.value} + ${ctx.startup.name}`,
      line: `I've been building with ${overlappingSkill.value} and wanted to reach out after reading about ${ctx.startup.name}.`,
    };
  }

  const sector = ctx.startup.sector[0] ?? 'early-stage tech';
  return {
    subjectTag: `${ctx.startup.name} (${sector})`,
    line: `I've been following ${ctx.startup.name}'s work in ${sector}.`,
  };
}

function pickProofOfWork(ctx: GroundingContext): { label: string; line: string } {
  const project = ctx.userFacts.find((f) => {
    if (f.kind !== 'project') return false;
    return ctx.startup.techTags.some((t) => f.value.toLowerCase().includes(t.toLowerCase()));
  }) ?? ctx.userFacts.find((f) => f.kind === 'project');

  const college = ctx.userFacts.find((f) => f.kind === 'college');
  const skills = ctx.userFacts
    .filter((f) => f.kind === 'skill')
    .slice(0, 3)
    .map((f) => f.value);

  const roleSummary = college
    ? `I'm a ${college.value} student working with ${skills.join(', ') || 'full-stack systems'}`
    : `I'm an engineer building with ${skills.join(', ') || 'TypeScript and backend systems'}`;

  if (project) {
    const rawName = project.value.split('(')[0]?.trim() ?? 'project';
    const isActionPhrase = /^(?:built|created|designed|developed|established|implemented|integrated|optimized)\b/i.test(
      rawName
    );
    const label = rawName.split(/\s+/).length <= 4 && !isActionPhrase ? rawName : skills[0] ?? 'project';
    const verbPhrase = isActionPhrase
      ? `recently ${rawName.charAt(0).toLowerCase()}${rawName.slice(1)}`
      : `recently built ${project.value}`;
    return {
      label,
      line: `${roleSummary}, and ${verbPhrase}.`,
    };
  }

  const company = ctx.userFacts.find((f) => f.kind === 'company');
  if (company) {
    return {
      label: company.value,
      line: `${roleSummary}, most recently at ${company.value}.`,
    };
  }

  return {
    label: skills[0] ?? 'engineer',
    line: `${roleSummary}.`,
  };
}

function buildWhyStartupLine(ctx: GroundingContext, tone: DraftTone): string {
  const oneLiner = ctx.startup.oneLiner.replace(/\.$/, '');
  if (tone === 'formal') {
    return `${ctx.startup.name}'s work (${oneLiner}) aligns closely with the problems I want to work on.`;
  }
  if (tone === 'direct') {
    return `${ctx.startup.name}'s focus (${oneLiner}) stood out immediately.`;
  }
  return `What stood out about ${ctx.startup.name} is its work: ${oneLiner}.`;
}

function buildAskLine(ctx: GroundingContext, ask: DraftAsk, tone: DraftTone): string {
  if (ask === 'feedback') {
    return tone === 'formal'
      ? `Would you be open to sharing brief feedback if I send a 1-pager on how I'd contribute at ${ctx.startup.name}?`
      : `Could I send a quick 1-pager on what I'd help ship at ${ctx.startup.name}?`;
  }
  if (ask === 'intro') {
    return `If someone else on the ${ctx.startup.name} team owns engineering hiring, could you point me to them?`;
  }
  return tone === 'formal'
    ? `Would you be open to a 15-minute call this week to see where I could help ${ctx.startup.name}?`
    : `Open to a 15-minute chat this week if ${ctx.startup.name} needs an extra pair of hands?`;
}

function buildSubject(sharedTag: string, proofLabel: string): string {
  const candidate = `${sharedTag} — ${proofLabel}`;
  const words = candidate.split(/\s+/);
  return words.slice(0, 8).join(' ');
}

export function buildFollowUps(
  founderName: string,
  startupName: string,
  techTags: string[],
  userName: string,
  originalSubject: string,
  proofLine?: string
): ComposedEmail['followUps'] {
  const fname = firstName(founderName);
  const hook = proofLine
    ? proofLine.replace(/\.$/, '')
    : `building with ${techTags.slice(0, 2).join(' and ') || 'modern systems'}`;
  return [
    {
      day: 5,
      subject: `Re: ${originalSubject}`,
      body: [
        `Hi ${fname},`,
        '',
        `Bumping this once in case it got buried — ${hook}, and would still love to share a short note on ${startupName}.`,
        '',
        `Would a 15-minute chat next week work?`,
        '',
        `Best,`,
        userName,
      ].join('\n'),
    },
    {
      day: 12,
      subject: `Re: ${originalSubject}`,
      body: [
        `Hi ${fname},`,
        '',
        `Last follow-up here so I don't crowd your inbox. Wishing you and the ${startupName} team a strong quarter ahead — feel free to reach out anytime if you're looking for help on ${techTags.slice(0, 2).join(' or ') || 'engineering'}.`,
        '',
        `Best,`,
        userName,
      ].join('\n'),
    },
  ];
}

async function tryOllamaPolish(
  subject: string,
  body: string,
  tone: DraftTone,
  ollamaUrl: string,
  ollamaModel: string
): Promise<{ subject: string; body: string } | null> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`${ollamaUrl.replace(/\/$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: ollamaModel,
        format: 'json',
        stream: false,
        system: 'rephrase only, add no new facts, keep every URL and name exactly',
        prompt: [
          `Lightly polish this cold email for a ${tone} tone.`,
          'STRICT RULES:',
          '1. Rephrase only, add no new facts, keep every URL and name exactly.',
          '2. Keep under 105 words, keep exactly 1 question, subject <= 8 words.',
          '3. Never use "hope this finds you well", "passionate", or "synergy".',
          'Return JSON: {"subject": string, "body": string}',
          '',
          `Subject: ${subject}`,
          `Body:\n${body}`,
        ].join('\n'),
      }),
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as { response?: string };
    if (!data.response) return null;
    const parsed = JSON.parse(data.response) as { subject?: string; body?: string };
    if (!parsed.subject || !parsed.body) return null;
    return { subject: parsed.subject.trim(), body: parsed.body.trim() };
  } catch {
    return null;
  }
}

export async function composeGroundedEmail(
  ctx: GroundingContext,
  options?: {
    tone?: DraftTone;
    ask?: DraftAsk;
    ollamaUrl?: string;
    ollamaModel?: string;
  }
): Promise<ComposedEmail> {
  const tone = options?.tone ?? 'warm';
  const ask = options?.ask ?? 'call';

  const opener = pickOpener(ctx);
  const proof = pickProofOfWork(ctx);
  const whyLine = buildWhyStartupLine(ctx, tone);
  const askLine = buildAskLine(ctx, ask, tone);

  const subject = buildSubject(opener.subjectTag, proof.label);
  const body = [
    `Hi ${firstName(ctx.founder.name)},`,
    '',
    `${opener.line} ${proof.line}`,
    '',
    `${whyLine} ${askLine}`,
    '',
    'Best,',
    ctx.userName,
  ].join('\n');

  const deterministicValidation = validateAndGroundEmail(subject, body, ctx);
  const followUps = buildFollowUps(
    ctx.founder.name,
    ctx.startup.name,
    ctx.startup.techTags,
    ctx.userName,
    subject,
    proof.line
  );

  if (options?.ollamaUrl) {
    const polished = await tryOllamaPolish(
      subject,
      body,
      tone,
      options.ollamaUrl,
      options.ollamaModel ?? 'qwen2.5:7b-instruct'
    );
    if (polished) {
      const polishValidation = validateAndGroundEmail(polished.subject, polished.body, ctx);
      // Hard rule: if validator fails on polish, discard polish and keep deterministic version
      if (polishValidation.lint.ok && polishValidation.lint.wordCount <= 115) {
        return {
          subject: polished.subject,
          body: polished.body,
          claims: polishValidation.claims,
          lint: polishValidation.lint,
          followUps,
          usedOllama: true,
        };
      }
    }
  }

  return {
    subject,
    body,
    claims: deterministicValidation.claims,
    lint: deterministicValidation.lint,
    followUps,
    usedOllama: false,
  };
}
