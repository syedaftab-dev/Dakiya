import type {
  ClaimEntry,
  DraftAsk,
  DraftStatus,
  DraftTone,
  Fact,
  FactInput,
  LintResult,
  MatchBreakdown,
  ParsedCV,
} from '@dakiya/shared';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const isFormData = init?.body instanceof FormData;
  const headers: Record<string, string> = isFormData
    ? {}
    : { 'Content-Type': 'application/json' };

  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    ...init,
    headers: {
      ...headers,
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

export interface PersonListItem {
  id: string;
  name: string;
  role: string;
  college: string | null;
  prevCompanies: string[] | null;
  city: string;
  sourceUrl: string;
  startup: {
    id: string;
    name: string;
    slug: string;
    website: string;
    domain: string;
    oneLiner: string;
    sector: string[];
    stage: string;
    hqCity: string;
    teamSizeBand: string | null;
    techTags: string[];
    hiringSignal: string | null;
    sourceUrl: string;
    verifiedAt: string;
  };
  rank: number;
  score: number | null;
  breakdown: MatchBreakdown | null;
  reasons: string[];
  replyLikelihood: 'high' | 'medium' | 'exploratory';
}

export interface PeopleResponse {
  total: number;
  totalCorpus: number;
  hasPersonalizedRanks: boolean;
  nextCursor: number | null;
  facets: {
    sectors: string[];
    stages: string[];
    cities: string[];
  };
  items: PersonListItem[];
}

export interface DraftBundleItem {
  draft: {
    id: string;
    matchId: string;
    subject: string;
    body: string;
    tone: DraftTone;
    ask: DraftAsk;
    claims: ClaimEntry[];
    status: DraftStatus;
    lint: LintResult;
    nextFollowUpAt: string | null;
    updatedAt: string;
  };
  match: {
    id: string;
    rank: number;
    score: number;
    breakdown: MatchBreakdown;
    reasons: string[];
  };
  founder: {
    id: string;
    name: string;
    role: string;
    college: string | null;
    prevCompanies: string[] | null;
    hometown: string | null;
    city: string | null;
    bio: string | null;
    sourceUrl: string;
  };
  startup: {
    id: string;
    name: string;
    website: string;
    domain: string;
    oneLiner: string;
    sector: string[];
    stage: string;
    hqCity: string;
    techTags: string[];
    hiringSignal: string | null;
    sourceUrl: string;
    verifiedAt: string;
  };
  facts: Fact[];
  followUps?: Array<{
    day: 5 | 12;
    subject: string;
    body: string;
  }>;
}

export interface PipelineResponse {
  counts: Record<string, number>;
  items: Array<{
    draftId: string;
    status: DraftStatus;
    subject: string;
    latestNote?: string;
    nextFollowUpAt: string | null;
    updatedAt: string;
    founder: { id: string; name: string; role: string };
    startup: { id: string; name: string; hqCity: string; stage: string };
    rank: number;
  }>;
}

export const api = {
  me: () => apiFetch<{ user: AuthUser | null }>('/api/auth/session'),
  login: (email: string, password: string) =>
    apiFetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  signup: (name: string, email: string, password: string) =>
    apiFetch<{ user: AuthUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getProfile: () =>
    apiFetch<{
      profile: {
        id: string;
        rawText: string;
        cvFilename: string | null;
        parsed: ParsedCV;
        confirmed: boolean;
      } | null;
      facts: Fact[];
    }>('/api/profile'),

  uploadCvFile: (file: File) => {
    const fd = new FormData();
    fd.append('cv', file);
    return apiFetch<{ profile: unknown; facts: Fact[] }>('/api/profile/upload', {
      method: 'POST',
      body: fd,
    });
  },

  uploadCvText: (rawText: string) =>
    apiFetch<{ profile: unknown; facts: Fact[] }>('/api/profile/upload', {
      method: 'POST',
      body: JSON.stringify({ rawText }),
    }),

  patchFacts: (facts: FactInput[], confirmed?: boolean) =>
    apiFetch<{ facts: Fact[] }>('/api/profile/facts', {
      method: 'PATCH',
      body: JSON.stringify({ facts, confirmed }),
    }),

  saveAnswers: (payload: Record<string, unknown>) =>
    apiFetch<{ parsed: ParsedCV; facts: Fact[] }>('/api/profile/answers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runMatch: () => apiFetch<{ total: number }>('/api/match/run', { method: 'POST' }),

  getPeople: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return apiFetch<PeopleResponse>(`/api/people${qs ? `?${qs}` : ''}`);
  },

  getPerson: (id: string) =>
    apiFetch<{
      founder: DraftBundleItem['founder'];
      startup: DraftBundleItem['startup'] | null;
      emailCandidates: Array<{
        id: string;
        address: string;
        pattern: string;
        status: string;
        mxOk: boolean;
        catchAll: boolean | null;
        notes: string | null;
      }>;
      match: DraftBundleItem['match'] | null;
    }>(`/api/people/${id}`),

  getDrafts: () => apiFetch<{ items: DraftBundleItem[] }>('/api/drafts'),

  generateDraftsStream: async (
    payload: { founderIds: string[]; tone: DraftTone; ask: DraftAsk },
    onProgress: (info: { current: number; total: number; founderName: string; startupName: string }) => void
  ) => {
    const res = await fetch(`${API_BASE}/api/drafts/generate?stream=1`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok || !res.body) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error ?? 'Failed to generate drafts');
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() ?? '';
      for (const block of blocks) {
        const lines = block.split('\n');
        const eventLine = lines.find((l) => l.startsWith('event: '));
        const dataLine = lines.find((l) => l.startsWith('data: '));
        if (!eventLine || !dataLine) continue;
        const evt = eventLine.slice(7).trim();
        const data = JSON.parse(dataLine.slice(6));
        if (evt === 'progress') {
          onProgress(data);
        }
      }
    }
  },

  updateDraft: (id: string, subject: string, body: string) =>
    apiFetch<{ draft: DraftBundleItem['draft'] }>(`/api/drafts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ subject, body }),
    }),

  approveDraft: (id: string) =>
    apiFetch<{ draft: DraftBundleItem['draft'] }>(`/api/drafts/${id}/approve`, {
      method: 'POST',
    }),

  testSendDraft: (id: string) =>
    apiFetch<{
      draft: DraftBundleItem['draft'];
      delivery: { mode: string; previewUrl?: string; accepted: string[] };
    }>(`/api/drafts/${id}/test-send`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  updateDraftStatus: (id: string, status: DraftStatus, note?: string, nextFollowUpAt?: string | null) =>
    apiFetch<{ draft: DraftBundleItem['draft'] }>(`/api/drafts/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note, nextFollowUpAt }),
    }),

  getPipeline: () => apiFetch<PipelineResponse>('/api/pipeline'),

  getMethodStats: () =>
    apiFetch<{
      startupsCount: number;
      foundersCount: number;
      sectorCounts: Record<string, number>;
      candidateSummary: Record<string, number>;
      emailSampleMarkdown: string;
      sourcesMarkdown: string;
      costModel: {
        freeTierInr: number;
        paidVerifyPer1kUsd: { low: number; high: number };
        top2PatternsPer1kFoundersUsd: { low: number; high: number };
        allPatternsPer1kFoundersUsd: { low: number; high: number };
      };
    }>('/api/method/stats'),
};
