import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FactInput, FactKind } from '@dakiya/shared';
import { api } from '../lib/api';

const SAMPLE_CV = `Aarav Sharma
Bengaluru, India | https://github.com/aarav-dev

Education
IIIT-DM Kurnool — B.Tech Computer Science (2022 - 2026)

Experience
Backend Intern at Razorpay (May 2025 - Jul 2025)

Projects
Tessera-RAG — Hybrid retrieval pipeline in TypeScript and PostgreSQL https://github.com/aarav-dev/tessera-rag
PulseQueue — Lightweight Redis job queue in Node.js

Skills
TypeScript, Node.js, PostgreSQL, React, Python, Docker, RAG, LLM

Interests
AI Developer Tools, Fintech, Hiring Tech`;

const FACT_KINDS: FactKind[] = [
  'college',
  'company',
  'project',
  'skill',
  'interest',
  'city',
  'hometown',
  'domain',
];

export function OnboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [rawText, setRawText] = useState('');
  const [college, setCollege] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [hometown, setHometown] = useState('');
  const [currentCity, setCurrentCity] = useState('');
  const [interestsInput, setInterestsInput] = useState('');
  const [githubUrl, setGithubUrl] = useState('');

  const [editableFacts, setEditableFacts] = useState<FactInput[]>([]);
  const [newKind, setNewKind] = useState<FactKind>('skill');
  const [newValue, setNewValue] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const meQuery = useQuery({ queryKey: ['auth', 'me'], queryFn: api.me, retry: false });
  const profileQuery = useQuery({
    queryKey: ['profile'],
    queryFn: api.getProfile,
    enabled: Boolean(meQuery.data?.user),
  });

  useEffect(() => {
    if (profileQuery.data) {
      const p = profileQuery.data.profile;
      if (p) {
        setRawText(p.rawText || '');
        setCollege(p.parsed.college ?? '');
        setGraduationYear(p.parsed.graduation_year ? String(p.parsed.graduation_year) : '');
        setHometown(p.parsed.hometown ?? '');
        setInterestsInput((p.parsed.interests ?? []).join(', '));
        setGithubUrl(p.parsed.links?.github ?? '');
      }
      setEditableFacts(
        profileQuery.data.facts.map((f) => ({
          id: f.id,
          kind: f.kind,
          value: f.value,
          source: f.source,
          weight: f.weight,
        }))
      );
    }
  }, [profileQuery.data]);

  const uploadFileMutation = useMutation({
    mutationFn: api.uploadCvFile,
    onSuccess: (res) => {
      setErrorMsg(null);
      setStatusMsg(`Extracted ${res.facts.length} facts from your file.`);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      setStep(2);
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Upload failed'),
  });

  const uploadTextMutation = useMutation({
    mutationFn: api.uploadCvText,
    onSuccess: (res) => {
      setErrorMsg(null);
      setStatusMsg(`Extracted ${res.facts.length} facts from your CV text.`);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      setStep(2);
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Parse failed'),
  });

  const saveAnswersMutation = useMutation({
    mutationFn: async () => {
      if (editableFacts.length > 0) {
        await api.patchFacts(editableFacts);
      }
      const interests = interestsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      return api.saveAnswers({
        college: college.trim() || null,
        graduationYear: graduationYear ? Number(graduationYear) : null,
        hometown: hometown.trim() || null,
        currentCity: currentCity.trim() || null,
        interests,
        githubUrl: githubUrl.trim() || '',
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setStatusMsg('Saved your answers into facts.');
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Could not save answers'),
  });

  const confirmAndMatchMutation = useMutation({
    mutationFn: async () => {
      await api.patchFacts(editableFacts, true);
      return api.runMatch();
    },
    onSuccess: () => {
      queryClient.invalidateQueries();
      navigate('/people');
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Failed to rank founders'),
  });

  const demoLoginMutation = useMutation({
    mutationFn: () => api.login('demo@dakiya.local', 'dakiya-demo-2026'),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  if (!meQuery.isLoading && !meQuery.data?.user) {
    return (
      <div className="sheet-panel max-w-xl mx-auto p-6 space-y-4">
        <h1 className="text-xl font-semibold">Sign in to save your CV facts</h1>
        <p className="text-sm text-ink-muted">
          Dakiya stores your extracted CV facts privately and only uses them to rank founders and
          ground your email claims. Use the Sign in button in the top bar, or try the pre-loaded
          demo account.
        </p>
        <button
          type="button"
          className="btn-primary"
          onClick={() => demoLoginMutation.mutate()}
        >
          Load demo account
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1 className="font-serif text-3xl font-normal tracking-tight">Add your background</h1>
            <p className="text-sm text-ink-muted mt-0.5">
              Every claim Dakiya writes later must trace back to a verified chip on the right.
            </p>
          </div>
          <span className="text-sm text-ink-muted tabular-nums">Step {step} of 3</span>
        </div>
        <div className="h-1 bg-rule/70 rounded-chip overflow-hidden">
          <div
            className="h-full bg-stamp transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-6 sheet-panel p-5 space-y-5">
          <div className="flex gap-2 border-b border-rule pb-3">
            {[
              { n: 1 as const, label: '01 Upload CV' },
              { n: 2 as const, label: '02 Quick questions' },
              { n: 3 as const, label: '03 Interests & links' },
            ].map((item) => (
              <button
                key={item.n}
                type="button"
                onClick={() => setStep(item.n)}
                className={`px-3 py-1.5 text-sm rounded-chip border ${
                  step === item.n
                    ? 'border-stamp text-stamp font-medium bg-paper'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="cv-file" className="block text-sm font-medium mb-1.5">
                  Drop a PDF, DOCX, or TXT resume (max 5 MB)
                </label>
                <input
                  id="cv-file"
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  className="block w-full text-sm border border-rule rounded-chip p-2 bg-paper"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) uploadFileMutation.mutate(file);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="cv-paste" className="text-sm font-medium">
                    Or paste CV text directly
                  </label>
                  <button
                    type="button"
                    className="text-xs text-stamp hover:underline"
                    onClick={() => setRawText(SAMPLE_CV)}
                  >
                    Fill sample student CV
                  </button>
                </div>
                <textarea
                  id="cv-paste"
                  rows={8}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  className="w-full border border-rule rounded-chip p-3 text-sm bg-sheet font-sans"
                  placeholder="Paste your education, internships, projects, and skills..."
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={uploadTextMutation.isPending || rawText.trim().length < 20}
                  onClick={() => uploadTextMutation.mutate(rawText)}
                >
                  {uploadTextMutation.isPending ? 'Reading CV…' : 'Parse CV & continue →'}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="q-college" className="block text-sm font-medium mb-1">
                  College or university
                </label>
                <input
                  id="q-college"
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  className="w-full border border-rule rounded-chip px-3 py-2 text-sm"
                  placeholder="e.g. IIIT-DM Kurnool, BITS Pilani, NIT Trichy"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="q-year" className="block text-sm font-medium mb-1">
                    Graduation year
                  </label>
                  <input
                    id="q-year"
                    type="number"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    className="w-full border border-rule rounded-chip px-3 py-2 text-sm"
                    placeholder="2026"
                  />
                </div>
                <div>
                  <label htmlFor="q-city" className="block text-sm font-medium mb-1">
                    Current city or hometown
                  </label>
                  <input
                    id="q-city"
                    type="text"
                    value={currentCity || hometown}
                    onChange={(e) => {
                      setCurrentCity(e.target.value);
                      if (!hometown) setHometown(e.target.value);
                    }}
                    className="w-full border border-rule rounded-chip px-3 py-2 text-sm"
                    placeholder="Bengaluru"
                  />
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
                  ← Back
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={async () => {
                    await saveAnswersMutation.mutateAsync();
                    setStep(3);
                  }}
                >
                  Save &amp; next →
                </button>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div>
                <label htmlFor="q-interests" className="block text-sm font-medium mb-1">
                  Sectors or topics you want to work on (comma-separated)
                </label>
                <input
                  id="q-interests"
                  type="text"
                  value={interestsInput}
                  onChange={(e) => setInterestsInput(e.target.value)}
                  className="w-full border border-rule rounded-chip px-3 py-2 text-sm"
                  placeholder="AI developer tools, Fintech infrastructure, B2B SaaS"
                />
              </div>

              <div>
                <label htmlFor="q-github" className="block text-sm font-medium mb-1">
                  GitHub or portfolio URL (optional)
                </label>
                <input
                  id="q-github"
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  className="w-full border border-rule rounded-chip px-3 py-2 text-sm"
                  placeholder="https://github.com/your-handle"
                />
              </div>

              <div className="flex justify-between pt-2">
                <button type="button" className="btn-secondary" onClick={() => setStep(2)}>
                  ← Back
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={saveAnswersMutation.isPending}
                  onClick={() => saveAnswersMutation.mutate()}
                >
                  Update facts
                </button>
              </div>
            </div>
          )}

          {statusMsg && <p className="text-sm text-ok">{statusMsg}</p>}
          {errorMsg && <p className="text-sm text-postmark">{errorMsg}</p>}
        </section>

        <section className="lg:col-span-6 sheet-panel p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-rule pb-3">
            <div>
              <h2 className="text-base font-semibold">What Dakiya read</h2>
              <p className="text-xs text-ink-muted">
                Edit or remove anything inaccurate before confirming.
              </p>
            </div>
            <span className="text-xs text-ink-muted">{editableFacts.length} facts</span>
          </div>

          {editableFacts.length === 0 ? (
            <p className="text-sm text-ink-muted py-6">
              No facts extracted yet. Upload or paste your CV on the left to populate chips here.
            </p>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {editableFacts.map((fact, idx) => (
                <div
                  key={`${fact.kind}-${idx}`}
                  className="flex items-center gap-2 rounded-chip border border-rule bg-paper/70 px-2.5 py-1.5 text-sm transition-colors focus-within:border-stamp focus-within:bg-sheet"
                >
                  <span className="text-xs text-ink-muted w-16 shrink-0">{fact.kind}</span>
                  <input
                    aria-label={`${fact.kind} fact`}
                    value={fact.value}
                    onChange={(e) => {
                      const next = [...editableFacts];
                      next[idx] = { ...fact, value: e.target.value };
                      setEditableFacts(next);
                    }}
                    className="flex-1 min-w-0 bg-transparent border-none text-sm text-ink focus:outline-none"
                  />
                  <span className="text-[11px] text-stamp shrink-0">
                    {fact.source === 'cv' ? 'CV' : 'You said'}
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove ${fact.value}`}
                    className="text-ink-muted hover:text-postmark ml-0.5 text-sm leading-none px-1"
                    onClick={() =>
                      setEditableFacts(editableFacts.filter((_, i) => i !== idx))
                    }
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <form
            className="flex flex-wrap gap-2 pt-2 border-t border-rule"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newValue.trim()) return;
              setEditableFacts([
                ...editableFacts,
                { kind: newKind, value: newValue.trim(), source: 'answer', weight: 1 },
              ]);
              setNewValue('');
            }}
          >
            <select
              aria-label="New fact kind"
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as FactKind)}
              className="border border-rule rounded-chip px-2 py-1.5 text-sm bg-sheet"
            >
              {FACT_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              placeholder="Add a verified skill, project, or city…"
              className="flex-1 min-w-[160px] border border-rule rounded-chip px-2.5 py-1.5 text-sm bg-sheet"
            />
            <button type="submit" className="btn-secondary text-sm py-1.5">
              Add chip
            </button>
          </form>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-rule">
            <button
              type="button"
              className="btn-primary"
              disabled={editableFacts.length === 0 || confirmAndMatchMutation.isPending}
              onClick={() => confirmAndMatchMutation.mutate()}
            >
              {confirmAndMatchMutation.isPending
                ? 'Ranking founders…'
                : 'Confirm facts & rank founders →'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
