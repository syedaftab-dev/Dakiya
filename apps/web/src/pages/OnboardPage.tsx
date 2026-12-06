import { useEffect, useRef, useState } from 'react';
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

function StepBadge({
  num,
  done,
  active,
}: {
  num: number;
  done?: boolean;
  active?: boolean;
}) {
  const bg = done ? 'bg-[#17724A]' : active ? 'bg-stamp' : 'bg-[#9AA9BB]';
  return (
    <span
      className={`w-[22px] h-[22px] rounded-full ${bg} text-white text-[12px] font-semibold leading-[22px] text-center inline-block shrink-0 transition-colors duration-200`}
    >
      {done ? '✓' : num}
    </span>
  );
}

export function OnboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cvFilename, setCvFilename] = useState<string | null>(null);
  const [rawText, setRawText] = useState('');
  const [college, setCollege] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [hometown, setHometown] = useState('');
  const [currentCity, setCurrentCity] = useState('');
  const [interestsInput, setInterestsInput] = useState('');
  const [githubUrl, setGithubUrl] = useState('');
  const [showPasteBox, setShowPasteBox] = useState(true);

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
        setCvFilename(p.cvFilename ?? null);
        setRawText(p.rawText || '');
        setCollege(p.parsed.college ?? '');
        setGraduationYear(p.parsed.graduation_year ? String(p.parsed.graduation_year) : '');
        setHometown(p.parsed.hometown ?? '');
        setInterestsInput((p.parsed.interests ?? []).join(', '));
        setGithubUrl(p.parsed.links?.github ?? '');
        if (p.cvFilename && profileQuery.data.facts.length > 0) {
          setShowPasteBox(false);
        }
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
      const fname = (res.profile as { cvFilename?: string | null } | null)?.cvFilename;
      setCvFilename(fname ?? 'Uploaded CV');
      setShowPasteBox(false);
      setStatusMsg(`Extracted ${res.facts.length} facts from your file.`);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Upload failed'),
  });

  const uploadTextMutation = useMutation({
    mutationFn: api.uploadCvText,
    onSuccess: (res) => {
      setErrorMsg(null);
      const fname = (res.profile as { cvFilename?: string | null } | null)?.cvFilename;
      setCvFilename(fname ?? 'pasted-cv.txt');
      setShowPasteBox(false);
      setStatusMsg(`Extracted ${res.facts.length} facts from your CV text.`);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Parse failed'),
  });

  const saveAnswersPayload = () => {
    const interests = interestsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      college: college.trim() || null,
      graduationYear: graduationYear ? Number(graduationYear) : null,
      hometown: hometown.trim() || null,
      currentCity: currentCity.trim() || null,
      interests,
      githubUrl: githubUrl.trim() || '',
    };
  };

  const saveAnswersMutation = useMutation({
    mutationFn: async () => {
      if (editableFacts.length > 0) {
        await api.patchFacts(editableFacts);
      }
      return api.saveAnswers(saveAnswersPayload());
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
      if (college.trim() || hometown.trim() || currentCity.trim() || interestsInput.trim() || githubUrl.trim()) {
        await api.saveAnswers(saveAnswersPayload());
      }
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
      <div className="sheet-panel max-w-xl mx-auto p-7 space-y-4">
        <h1 className="text-xl font-bold text-ink">Sign in to save your CV facts</h1>
        <p className="text-sm text-ink-muted leading-relaxed">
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

  const cvUploaded = editableFacts.length > 0 || Boolean(cvFilename);
  const cvFactsWithIndex = editableFacts
    .map((f, idx) => ({ f, idx }))
    .filter((entry) => entry.f.source === 'cv');
  const answerFactsWithIndex = editableFacts
    .map((f, idx) => ({ f, idx }))
    .filter((entry) => entry.f.source !== 'cv');

  const fileExtLabel = (cvFilename ?? 'CV').split('.').pop()?.toUpperCase().slice(0, 4) || 'CV';

  return (
    <div className="max-w-[1100px] mx-auto space-y-6">
      <div>
        <h1 className="text-[30px] font-bold tracking-[-0.01em] text-ink">
          Add your background
        </h1>
        <p className="text-[15px] text-ink-muted mt-1">
          Upload your CV and answer two questions. Every claim in a letter traces back to what you
          confirm here.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_400px] gap-6 items-start">
        <section className="sheet-panel divide-y divide-[#EDF1F6]">
          <div className="p-6 sm:p-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <StepBadge num={1} done={cvUploaded} active={!cvUploaded} />
                <h2 className="text-[15px] font-semibold text-ink">Upload your CV</h2>
              </div>
              <button
                type="button"
                className="text-xs font-medium text-stamp hover:underline transition-colors duration-200"
                onClick={() => {
                  setRawText(SAMPLE_CV);
                  setShowPasteBox(true);
                }}
              >
                Fill sample student CV
              </button>
            </div>

            {cvFilename && (
              <div className="flex items-center gap-3.5 bg-paper rounded-[12px] px-4 py-3.5">
                <span className="w-[38px] h-[38px] rounded-[10px] bg-[#FAE0E0] text-[#9F2A1E] grid place-items-center text-[12px] font-semibold shrink-0">
                  {fileExtLabel}
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink truncate">{cvFilename}</div>
                  <div className="text-[13px] text-ink-muted">
                    {editableFacts.length} facts found
                  </div>
                </div>
                <div className="ml-auto flex items-center gap-3">
                  <button
                    type="button"
                    className="text-sm font-medium text-stamp hover:underline transition-colors duration-200"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    className="text-xs font-medium text-ink-muted hover:text-ink transition-colors duration-200"
                    onClick={() => setShowPasteBox((v) => !v)}
                  >
                    {showPasteBox ? 'Hide text' : 'Edit text'}
                  </button>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="cv-file"
                className={cvFilename ? 'sr-only' : 'block text-sm text-ink-muted mb-2'}
              >
                Drop a PDF, DOCX, or TXT resume (max 5 MB)
              </label>
              <input
                ref={fileInputRef}
                id="cv-file"
                type="file"
                accept=".pdf,.docx,.txt,.md"
                className={
                  cvFilename
                    ? 'sr-only'
                    : 'input-field w-full py-2.5 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#E6EDF8] file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-stamp hover:file:bg-[#DCE8FB] cursor-pointer'
                }
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadFileMutation.mutate(file);
                }}
              />
            </div>

            {showPasteBox && (
              <div className="space-y-3">
                <label htmlFor="cv-paste" className="block text-xs font-medium text-ink-muted">
                  Or paste CV text directly
                </label>
                <textarea
                  id="cv-paste"
                  rows={6}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  className="input-field w-full font-sans resize-y"
                  placeholder="Paste your education, internships, projects, and skills..."
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={uploadTextMutation.isPending || rawText.trim().length < 20}
                    onClick={() => uploadTextMutation.mutate(rawText)}
                  >
                    {uploadTextMutation.isPending ? 'Reading CV…' : 'Parse CV & continue →'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5">
              <StepBadge num={2} active={cvUploaded} />
              <h2 className="text-[15px] font-semibold text-ink">
                Where did you grow up &amp; study?
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="q-city" className="block text-xs font-medium text-ink-muted mb-1.5">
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
                  className="input-field w-full"
                  placeholder="Bengaluru"
                />
              </div>
              <div>
                <label htmlFor="q-college" className="block text-xs font-medium text-ink-muted mb-1.5">
                  College or university
                </label>
                <input
                  id="q-college"
                  type="text"
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  className="input-field w-full"
                  placeholder="IIIT-DM Kurnool"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="q-year" className="block text-xs font-medium text-ink-muted mb-1.5">
                  Graduation year
                </label>
                <input
                  id="q-year"
                  type="number"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="input-field w-full"
                  placeholder="2026"
                />
              </div>
              <div>
                <label htmlFor="q-github" className="block text-xs font-medium text-ink-muted mb-1.5">
                  GitHub or portfolio URL (optional)
                </label>
                <input
                  id="q-github"
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  className="input-field w-full"
                  placeholder="https://github.com/your-handle"
                />
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-7 space-y-4">
            <div className="flex items-center gap-2.5">
              <StepBadge num={3} active={Boolean(interestsInput.trim())} />
              <h2 className="text-[15px] font-semibold text-ink">
                What do you spend real time on?
              </h2>
            </div>

            <div>
              <label htmlFor="q-interests" className="block text-xs font-medium text-ink-muted mb-1.5">
                Topics &amp; sectors (comma-separated)
              </label>
              <textarea
                id="q-interests"
                rows={3}
                value={interestsInput}
                onChange={(e) => setInterestsInput(e.target.value)}
                className="input-field w-full resize-none"
                placeholder="Building LLM tools, backend systems, fintech infrastructure"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={saveAnswersMutation.isPending}
                onClick={() => saveAnswersMutation.mutate()}
              >
                {saveAnswersMutation.isPending ? 'Saving…' : 'Save answers'}
              </button>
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

            {statusMsg && (
              <p className="text-sm font-medium text-ok bg-[#E3F4EB] rounded-[12px] px-3.5 py-2">
                {statusMsg}
              </p>
            )}
            {errorMsg && (
              <p className="text-sm font-medium text-[#9F2A1E] bg-[#FDECEA] rounded-[12px] px-3.5 py-2">
                {errorMsg}
              </p>
            )}
          </div>
        </section>

        <section className="sheet-panel p-6 sm:p-7 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[17px] font-semibold text-ink">What Dakiya read</h2>
            <span className="text-[13px] text-ink-muted">Edit anything wrong</span>
          </div>

          {editableFacts.length === 0 ? (
            <p className="text-sm text-ink-muted py-6 border-t border-[#EDF1F6]">
              No facts extracted yet. Upload or paste your CV on the left to populate facts here.
            </p>
          ) : (
            <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
              {cvFactsWithIndex.length > 0 && (
                <div>
                  <div className="text-[13px] font-semibold text-stamp mb-1">From your CV</div>
                  <div>
                    {cvFactsWithIndex.map(({ f: fact, idx }) => (
                      <div
                        key={`${fact.kind}-${idx}`}
                        className="flex items-center justify-between gap-2 py-2 border-t border-[#EDF1F6] text-sm"
                      >
                        <span className="text-ink-muted capitalize shrink-0">{fact.kind}</span>
                        <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
                          <input
                            aria-label={`${fact.kind} fact`}
                            value={fact.value}
                            onChange={(e) => {
                              const next = [...editableFacts];
                              next[idx] = { ...fact, value: e.target.value };
                              setEditableFacts(next);
                            }}
                            className="w-full min-w-0 text-right font-semibold bg-transparent border-0 rounded-[8px] px-2 py-0.5 text-ink focus:bg-paper focus:outline-none focus:ring-2 focus:ring-[#DCE8FB] transition-colors duration-200"
                          />
                          <button
                            type="button"
                            aria-label={`Remove ${fact.value}`}
                            className="text-ink-muted hover:text-[#9F2A1E] text-sm px-1 rounded transition-colors duration-200"
                            onClick={() =>
                              setEditableFacts(editableFacts.filter((_, i) => i !== idx))
                            }
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {answerFactsWithIndex.length > 0 && (
                <div>
                  <div className="text-[13px] font-semibold text-stamp mb-1">From your answers</div>
                  <div>
                    {answerFactsWithIndex.map(({ f: fact, idx }) => (
                      <div
                        key={`${fact.kind}-${idx}`}
                        className="flex items-center justify-between gap-2 py-2 border-t border-[#EDF1F6] text-sm"
                      >
                        <span className="text-ink-muted capitalize shrink-0">{fact.kind}</span>
                        <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-end">
                          <input
                            aria-label={`${fact.kind} fact`}
                            value={fact.value}
                            onChange={(e) => {
                              const next = [...editableFacts];
                              next[idx] = { ...fact, value: e.target.value };
                              setEditableFacts(next);
                            }}
                            className="w-full min-w-0 text-right font-semibold bg-transparent border-0 rounded-[8px] px-2 py-0.5 text-ink focus:bg-paper focus:outline-none focus:ring-2 focus:ring-[#DCE8FB] transition-colors duration-200"
                          />
                          <button
                            type="button"
                            aria-label={`Remove ${fact.value}`}
                            className="text-ink-muted hover:text-[#9F2A1E] text-sm px-1 rounded transition-colors duration-200"
                            onClick={() =>
                              setEditableFacts(editableFacts.filter((_, i) => i !== idx))
                            }
                          >
                            ×
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <form
            className="flex flex-wrap gap-2 pt-3 border-t border-[#EDF1F6]"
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
              className="input-field min-h-[40px] px-3 text-sm"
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
              placeholder="Add skill or project fact (e.g. Rust)"
              className="input-field flex-1 min-w-[140px] min-h-[40px] text-sm"
            />
            <button type="submit" className="btn-secondary btn-sm">
              Add
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
