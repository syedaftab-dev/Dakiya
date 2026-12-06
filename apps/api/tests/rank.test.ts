import { describe, expect, it } from 'vitest';
import type { FactInput } from '@dakiya/shared';
import {
  rankFounders,
  type RankableFounder,
  type RankableStartup,
} from '../src/services/rank/scorer.js';
import { trigramSimilarity } from '../src/services/rank/trigram.js';

const STARTUPS: RankableStartup[] = [
  {
    id: 's-devtools',
    name: 'Sarvam Labs',
    oneLiner: 'Full-stack generative AI platform and LLM tooling for Indian languages',
    sector: ['AI', 'Developer Tools'],
    stage: 'Series A',
    hqCity: 'Bengaluru',
    teamSizeBand: '20-50',
    techTags: ['Python', 'PyTorch', 'LLM', 'RAG', 'TypeScript'],
    hiringSignal: 'Hiring AI & backend interns',
    verifiedAt: '2026-12-05',
  },
  {
    id: 's-fintech',
    name: 'Setu',
    oneLiner: 'API infrastructure for Indian fintech, UPI, and Account Aggregator',
    sector: ['Fintech', 'B2B SaaS'],
    stage: 'Series A',
    hqCity: 'Bengaluru',
    teamSizeBand: '50-100',
    techTags: ['Go', 'PostgreSQL', 'TypeScript', 'Kafka'],
    hiringSignal: 'Open engineering roles',
    verifiedAt: '2026-12-05',
  },
  {
    id: 's-climate',
    name: 'Log9',
    oneLiner: 'Commercial EV battery technology and rapid charging infrastructure',
    sector: ['Climate', 'DeepTech'],
    stage: 'Series B',
    hqCity: 'Bengaluru',
    teamSizeBand: '100-200',
    techTags: ['Embedded C', 'BMS', 'Python'],
    hiringSignal: null,
    verifiedAt: '2026-12-04',
  },
  {
    id: 's-health',
    name: 'Qure.ai',
    oneLiner: 'Medical imaging AI for chest X-ray and CT triage',
    sector: ['HealthTech', 'AI'],
    stage: 'Series B',
    hqCity: 'Mumbai',
    teamSizeBand: '100-200',
    techTags: ['PyTorch', 'Computer Vision', 'Docker'],
    hiringSignal: 'Hiring ML engineers',
    verifiedAt: '2026-12-05',
  },
  {
    id: 's-hiring',
    name: 'Cutshort',
    oneLiner: 'Signal-driven tech hiring network connecting engineers and startups',
    sector: ['Hiring', 'B2B SaaS'],
    stage: 'Seed',
    hqCity: 'Pune',
    teamSizeBand: '15-40',
    techTags: ['Node.js', 'React', 'PostgreSQL', 'TypeScript'],
    hiringSignal: 'Hiring product engineers',
    verifiedAt: '2026-12-05',
  },
];

const FOUNDERS: RankableFounder[] = [
  {
    id: 'f-ai',
    startupId: 's-devtools',
    name: 'Vivek Raghavan',
    role: 'Co-founder',
    college: 'IIT Delhi',
    prevCompanies: ['AI4Bharat'],
    hometown: null,
    city: 'Bengaluru',
    bio: 'Co-founder building sovereign AI infrastructure.',
  },
  {
    id: 'f-fintech',
    startupId: 's-fintech',
    name: 'Sahil Kini',
    role: 'Co-founder & CEO',
    college: 'IIT Madras',
    prevCompanies: ['Razorpay'],
    hometown: 'Bengaluru',
    city: 'Bengaluru',
    bio: 'Building financial API primitives.',
  },
  {
    id: 'f-climate',
    startupId: 's-climate',
    name: 'Akshay Singhal',
    role: 'Founder & CEO',
    college: 'IIT Roorkee',
    prevCompanies: null,
    hometown: null,
    city: 'Bengaluru',
    bio: 'Battery materials and deep-tech founder.',
  },
  {
    id: 'f-health',
    startupId: 's-health',
    name: 'Prashant Warier',
    role: 'Co-founder & CEO',
    college: 'IIT Delhi',
    prevCompanies: ['Fractal'],
    hometown: null,
    city: 'Mumbai',
    bio: 'Applied machine learning for healthcare diagnostics.',
  },
  {
    id: 'f-hiring',
    startupId: 's-hiring',
    name: 'Nikunj Verma',
    role: 'Co-founder & CEO',
    college: 'IIIT Hyderabad',
    prevCompanies: null,
    hometown: 'Pune',
    city: 'Pune',
    bio: 'Building signal-based hiring workflows.',
  },
];

describe('deterministic founder ranker (5 golden cases)', () => {
  it('Case 1: IIIT student with RAG/LLM skills ranks IIIT-family & AI founders in top 3', () => {
    const facts: FactInput[] = [
      { kind: 'college', value: 'IIIT-DM Kurnool', source: 'cv', weight: 1.4 },
      { kind: 'skill', value: 'Python', source: 'cv', weight: 1 },
      { kind: 'skill', value: 'RAG', source: 'cv', weight: 1 },
      { kind: 'skill', value: 'LLM', source: 'cv', weight: 1 },
      { kind: 'project', value: 'Tessera-RAG', source: 'cv', weight: 1.3 },
      { kind: 'interest', value: 'AI Developer Tools', source: 'answer', weight: 1 },
    ];
    const ranked = rankFounders(facts, FOUNDERS, STARTUPS);
    const top3 = ranked.slice(0, 3).map((r) => r.founderId);
    expect(top3).toContain('f-ai');
    expect(top3).toContain('f-hiring');
    expect(ranked[0]?.reasons.length).toBeGreaterThan(0);
  });

  it('Case 2: Ex-Razorpay Bengaluru candidate ranks Fintech ex-Razorpay founder #1', () => {
    const facts: FactInput[] = [
      { kind: 'company', value: 'Razorpay', source: 'cv', weight: 1.3 },
      { kind: 'city', value: 'Bengaluru', source: 'answer', weight: 1 },
      { kind: 'skill', value: 'Go', source: 'cv', weight: 1 },
      { kind: 'skill', value: 'PostgreSQL', source: 'cv', weight: 1 },
      { kind: 'interest', value: 'Fintech APIs', source: 'answer', weight: 1 },
    ];
    const ranked = rankFounders(facts, FOUNDERS, STARTUPS);
    expect(ranked[0]?.founderId).toBe('f-fintech');
    expect(ranked[0]?.reasons.some((r) => r.includes('Razorpay'))).toBe(true);
  });

  it('Case 3: Mumbai PyTorch Computer Vision candidate ranks Qure.ai in top 2', () => {
    const facts: FactInput[] = [
      { kind: 'city', value: 'Mumbai', source: 'answer', weight: 1 },
      { kind: 'skill', value: 'PyTorch', source: 'cv', weight: 1 },
      { kind: 'skill', value: 'Computer Vision', source: 'cv', weight: 1 },
      { kind: 'interest', value: 'HealthTech medical AI', source: 'answer', weight: 1 },
    ];
    const ranked = rankFounders(facts, FOUNDERS, STARTUPS);
    const top2 = ranked.slice(0, 2).map((r) => r.founderId);
    expect(top2).toContain('f-health');
  });

  it('Case 4: Pune Node/React/TypeScript candidate ranks Cutshort #1 with IIIT/Pune signals', () => {
    const facts: FactInput[] = [
      { kind: 'college', value: 'IIIT Hyderabad', source: 'cv', weight: 1.4 },
      { kind: 'hometown', value: 'Pune', source: 'answer', weight: 1 },
      { kind: 'skill', value: 'Node.js', source: 'cv', weight: 1 },
      { kind: 'skill', value: 'React', source: 'cv', weight: 1 },
      { kind: 'skill', value: 'TypeScript', source: 'cv', weight: 1 },
      { kind: 'interest', value: 'Hiring B2B SaaS', source: 'answer', weight: 1 },
    ];
    const ranked = rankFounders(facts, FOUNDERS, STARTUPS);
    expect(ranked[0]?.founderId).toBe('f-hiring');
    expect(ranked[0]?.replyLikelihood).toBe('high');
  });

  it('Case 5: Tie-break prefers hiring signal and more recent verifiedAt', () => {
    const tiedStartups: RankableStartup[] = [
      {
        id: 'a',
        name: 'Alpha',
        oneLiner: 'SaaS tool',
        sector: ['SaaS'],
        stage: 'Seed',
        hqCity: 'Jaipur',
        teamSizeBand: '10-20',
        techTags: ['Rust'],
        hiringSignal: null,
        verifiedAt: '2026-12-01',
      },
      {
        id: 'b',
        name: 'Beta',
        oneLiner: 'SaaS tool',
        sector: ['SaaS'],
        stage: 'Seed',
        hqCity: 'Jaipur',
        teamSizeBand: '10-20',
        techTags: ['Rust'],
        hiringSignal: 'Hiring interns',
        verifiedAt: '2026-12-05',
      },
    ];
    const tiedFounders: RankableFounder[] = [
      {
        id: 'fa',
        startupId: 'a',
        name: 'Founder A',
        role: 'Founder',
        college: null,
        prevCompanies: null,
        hometown: null,
        city: 'Jaipur',
        bio: null,
      },
      {
        id: 'fb',
        startupId: 'b',
        name: 'Founder B',
        role: 'Founder',
        college: null,
        prevCompanies: null,
        hometown: null,
        city: 'Jaipur',
        bio: null,
      },
    ];
    const ranked = rankFounders([{ kind: 'skill', value: 'Python', source: 'cv', weight: 1 }], tiedFounders, tiedStartups);
    expect(ranked[0]?.founderId).toBe('fb');
  });

  it('trigramSimilarity ranks close typos higher than unrelated names', () => {
    expect(trigramSimilarity('Sarvm', 'Sarvam AI')).toBeGreaterThan(
      trigramSimilarity('Sarvm', 'Razorpay')
    );
    expect(trigramSimilarity('Nikuj Verma', 'Nikunj Verma')).toBeGreaterThan(0.45);
  });
});
