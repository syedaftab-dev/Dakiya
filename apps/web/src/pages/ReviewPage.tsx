import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClaimEntry, DraftAsk, DraftTone } from '@dakiya/shared';
import { api } from '../lib/api';
import { Avatar, StartupBadge } from '../components/Avatar';

export function ReviewPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const requestedDraftId = searchParams.get('draft');
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredClaim, setHoveredClaim] = useState<ClaimEntry | null>(null);
  const [hoveredFactId, setHoveredFactId] = useState<string | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [tone, setTone] = useState<DraftTone>('warm');
  const [ask, setAsk] = useState<DraftAsk>('call');
  const [mobileTab, setMobileTab] = useState<'evidence' | 'letter'>('letter');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [mailpitPreviewUrl, setMailpitPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const draftsQuery = useQuery({
    queryKey: ['drafts'],
    queryFn: api.getDrafts,
  });

  const items = draftsQuery.data?.items ?? [];

  useEffect(() => {
    if (!requestedDraftId || items.length === 0) return;
    const idx = items.findIndex((item) => item.draft.id === requestedDraftId);
    if (idx >= 0) setActiveIndex(idx);
  }, [requestedDraftId, items.length]);

  const current = items[activeIndex] ?? items[0] ?? null;

  useEffect(() => {
    if (current) {
      setSubject(current.draft.subject);
      setBody(current.draft.body);
      setTone(current.draft.tone);
      setAsk(current.draft.ask);
      setHoveredClaim(null);
      setHoveredFactId(null);
      setEditMode(false);
    }
  }, [current?.draft.id, current?.draft.updatedAt]);

  const saveEditMutation = useMutation({
    mutationFn: () => api.updateDraft(current!.draft.id, subject, body),
    onSuccess: () => {
      setErrorMsg(null);
      setEditMode(false);
      setFeedbackMsg('Saved and re-checked grounding.');
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Save failed'),
  });

  const regenerateMutation = useMutation({
    mutationFn: () =>
      api.generateDraftsStream(
        { founderIds: [current!.founder.id], tone, ask },
        () => {}
      ),
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Regenerated grounded draft.');
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Regenerate failed'),
  });

  const approveMutation = useMutation({
    mutationFn: async (advance: boolean) => {
      const res = await api.approveDraft(current!.draft.id);
      return { res, advance };
    },
    onSuccess: ({ advance }) => {
      setErrorMsg(null);
      setFeedbackMsg('Draft approved.');
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      if (advance && activeIndex < items.length - 1) {
        setActiveIndex((i) => i + 1);
      }
    },
    onError: (err) => setErrorMsg(err instanceof Error ? err.message : 'Cannot approve draft'),
  });

  const testSendMutation = useMutation({
    mutationFn: () => api.testSendDraft(current!.draft.id),
    onSuccess: (res) => {
      setErrorMsg(null);
      if (res.delivery.mode === 'mailpit') {
        setMailpitPreviewUrl(res.delivery.previewUrl ?? 'http://localhost:8025');
        setFeedbackMsg(
          `Test email captured in local Mailpit for ${res.delivery.accepted.join(', ')} (not sent to external Gmail/college mail unless real SMTP credentials are set in .env).`
        );
      } else {
        setMailpitPreviewUrl(res.delivery.previewUrl ?? null);
        setFeedbackMsg(`Test email sent to ${res.delivery.accepted.join(', ')}.`);
      }
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
    },
    onError: (err) => {
      setMailpitPreviewUrl(null);
      setErrorMsg(err instanceof Error ? err.message : 'Test-send failed');
    },
  });

  // Keyboard shortcuts: A approve & next, J next, K prev
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'j' || e.key === 'J') {
        setActiveIndex((i) => Math.min(items.length - 1, i + 1));
      } else if (e.key === 'k' || e.key === 'K') {
        setActiveIndex((i) => Math.max(0, i - 1));
      } else if ((e.key === 'a' || e.key === 'A') && current?.draft.lint.ok) {
        approveMutation.mutate(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [items.length, current?.draft.id, current?.draft.lint.ok]);

  const activeFactIds = useMemo(() => {
    const ids = new Set<string>();
    if (hoveredFactId) ids.add(hoveredFactId);
    if (hoveredClaim) {
      for (const fid of hoveredClaim.factIds) ids.add(fid);
    }
    return ids;
  }, [hoveredClaim, hoveredFactId]);

  if (draftsQuery.isLoading) {
    return <p className="text-sm text-ink-muted py-6">Loading review queue…</p>;
  }

  if (draftsQuery.isError) {
    return (
      <div className="sheet-panel max-w-xl mx-auto p-7 space-y-3">
        <h1 className="text-xl font-bold text-ink">Sign in to review drafts</h1>
        <p className="text-sm text-ink-muted">
          Use the Demo account button above or sign in, then pick founders from People to draft.
        </p>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="sheet-panel max-w-xl mx-auto p-7 space-y-4">
        <h1 className="text-xl font-bold text-ink">No drafts in your queue yet</h1>
        <p className="text-sm text-ink-muted">
          Select one or more founders on the People screen and click Draft email.
        </p>
        <Link to="/people" className="btn-primary no-underline">
          Browse ranked founders →
        </Link>
      </div>
    );
  }

  const { draft, match, founder, startup, facts } = current;
  const hasUnsavedChanges = subject !== draft.subject || body !== draft.body;
  const factById = new Map(facts.map((f) => [f.id, f]));

  const groundedClaims = draft.claims.filter(
    (c) => c.grounded && (c.factIds.length > 0 || Boolean(c.founderFact))
  );
  const ungroundedClaims = draft.claims.filter((c) => !c.grounded);
  const claimNumberByIdx = new Map<number, number>();
  groundedClaims.forEach((c, idx) => claimNumberByIdx.set(c.sentenceIdx, idx + 1));

  const founderFirstName = founder.name.trim().split(/\s+/)[0] || founder.name;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/people" className="btn-secondary btn-sm no-underline">
          ← Back to people
        </Link>

        <div className="flex items-center gap-2.5">
          <div className="flex lg:hidden border border-rule rounded-full p-0.5 bg-sheet">
            <button
              type="button"
              className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-colors duration-200 ${
                mobileTab === 'letter' ? 'bg-[#E6EDF8] text-stamp' : 'text-ink-muted'
              }`}
              onClick={() => setMobileTab('letter')}
            >
              Letter
            </button>
            <button
              type="button"
              className={`px-3.5 py-1 text-xs font-semibold rounded-full transition-colors duration-200 ${
                mobileTab === 'evidence' ? 'bg-[#E6EDF8] text-stamp' : 'text-ink-muted'
              }`}
              onClick={() => setMobileTab('evidence')}
            >
              Evidence
            </button>
          </div>

          <span className="text-[13.5px] text-ink-muted tabular-nums">
            Draft {activeIndex + 1} of {items.length}
          </span>
          <button
            type="button"
            aria-label="Prev (K)"
            title="Prev (K)"
            className="btn-secondary btn-sm px-3.5"
            disabled={activeIndex === 0}
            onClick={() => {
              setFeedbackMsg(null);
              setErrorMsg(null);
              setMailpitPreviewUrl(null);
              setActiveIndex((i) => Math.max(0, i - 1));
            }}
          >
            ←
          </button>
          <button
            type="button"
            aria-label="Next (J)"
            title="Next (J)"
            className="btn-secondary btn-sm px-3.5"
            disabled={activeIndex >= items.length - 1}
            onClick={() => {
              setFeedbackMsg(null);
              setErrorMsg(null);
              setMailpitPreviewUrl(null);
              setActiveIndex((i) => Math.min(items.length - 1, i + 1));
            }}
          >
            →
          </button>
          <button
            type="button"
            className="hidden sm:inline-block text-xs font-semibold text-stamp hover:underline disabled:opacity-40 ml-1"
            disabled={!draft.lint.ok || hasUnsavedChanges || approveMutation.isPending}
            onClick={() => approveMutation.mutate(true)}
          >
            Approve &amp; next (A)
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="sheet-panel px-5 py-3 text-sm font-medium text-ok bg-[#E3F4EB] border-[#CBEAD9] flex flex-wrap items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          {mailpitPreviewUrl && (
            <a
              href={mailpitPreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="text-stamp font-semibold hover:underline shrink-0"
            >
              Open Mailpit inbox ↗
            </a>
          )}
        </div>
      )}
      {errorMsg && (
        <div className="sheet-panel px-5 py-3 text-sm font-medium text-[#9F2A1E] bg-[#FDECEA] border-[#FADCD9]">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
        <section
          className={`space-y-4 ${mobileTab === 'letter' ? 'block' : 'hidden lg:block'}`}
        >
          <div className="flex flex-wrap items-center gap-3.5">
            <Avatar name={founder.name} toneIndex={activeIndex} />
            <div className="min-w-0">
              <h1 className="text-[22px] font-semibold leading-tight text-ink">
                {founder.name}
              </h1>
              <div className="text-[13.5px] text-ink-muted">
                {founder.role} at {startup.name} · {startup.hqCity} · Status:{' '}
                <span className="font-medium text-ink">{draft.status}</span>
              </div>
            </div>
            <span
              className={`status-pill ml-auto ${
                !draft.lint.ok
                  ? 'status-pill-flag'
                  : draft.status === 'approved'
                    ? 'status-pill-ok'
                    : ''
              }`}
            >
              {ungroundedClaims.length > 0
                ? `${ungroundedClaims.length} claim${ungroundedClaims.length > 1 ? 's' : ''} to fix`
                : !draft.lint.ok
                  ? 'Check phrasing'
                  : draft.status === 'approved'
                    ? 'Approved'
                    : 'All claims grounded'}
            </span>
          </div>

          <div className="sheet-panel px-4 py-3 flex flex-wrap items-center gap-3">
            <span className="text-[13.5px] text-ink-muted shrink-0">Subject</span>
            {editMode ? (
              <input
                type="text"
                aria-label="Subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="input-field min-h-[38px] flex-1 min-w-[200px] font-medium text-sm"
              />
            ) : (
              <span className="font-medium text-ink flex-1 min-w-[200px]">{subject}</span>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  navigator.clipboard?.writeText(`Subject: ${draft.subject}\n\n${draft.body}`);
                  setMailpitPreviewUrl(null);
                  setFeedbackMsg('Copied subject & letter to clipboard.');
                }}
              >
                Copy email
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => setEditMode((v) => !v)}
              >
                {editMode ? 'Inspect claims' : 'Edit letter'}
              </button>
            </div>
          </div>

          <div className="letter-sheet">
            {editMode ? (
              <div className="space-y-4">
                <textarea
                  aria-label="Edit email letter body"
                  rows={11}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="input-field w-full letter-prose text-[18px] resize-y"
                />
                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      setSubject(draft.subject);
                      setBody(draft.body);
                      setEditMode(false);
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-sm"
                    disabled={saveEditMutation.isPending}
                    onClick={() => saveEditMutation.mutate()}
                  >
                    {saveEditMutation.isPending ? 'Checking…' : 'Save & re-verify grounding'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="letter-prose space-y-4">
                {draft.claims.map((claim) => {
                  const hasHighlight =
                    claim.factIds.some((id) => activeFactIds.has(id)) ||
                    hoveredClaim?.sentenceIdx === claim.sentenceIdx;

                  if (!claim.grounded) {
                    return (
                      <p key={claim.sentenceIdx}>
                        <span
                          className={`claim-ungrounded ${hasHighlight ? 'claim-active' : ''}`}
                          title={claim.reason ?? 'Not in your profile or theirs'}
                          onMouseEnter={() => setHoveredClaim(claim)}
                          onMouseLeave={() => setHoveredClaim(null)}
                        >
                          {claim.sentence}
                        </span>
                        <span className="block font-sans text-xs text-[#9F2A1E] mt-1.5">
                          {claim.reason ?? 'Not in your profile or theirs'}
                        </span>
                      </p>
                    );
                  }

                  const claimNum = claimNumberByIdx.get(claim.sentenceIdx);
                  return (
                    <p key={claim.sentenceIdx}>
                      {claimNum ? (
                        <span
                          className={`claim-grounded ${hasHighlight ? 'claim-active' : ''}`}
                          onMouseEnter={() => setHoveredClaim(claim)}
                          onMouseLeave={() => setHoveredClaim(null)}
                          onClick={() => setHoveredClaim(claim)}
                        >
                          {claim.sentence}
                          <sup>{claimNum}</sup>
                        </span>
                      ) : (
                        <span>{claim.sentence}</span>
                      )}
                    </p>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <select
              aria-label="Draft tone"
              value={tone}
              onChange={(e) => setTone(e.target.value as DraftTone)}
              className="input-field min-h-[44px] text-sm font-medium"
            >
              <option value="warm">Tone: Warm</option>
              <option value="direct">Tone: Direct</option>
              <option value="formal">Tone: Formal</option>
            </select>
            <select
              aria-label="Draft ask"
              value={ask}
              onChange={(e) => setAsk(e.target.value as DraftAsk)}
              className="input-field min-h-[44px] text-sm font-medium"
            >
              <option value="call">Ask: 15-min call</option>
              <option value="feedback">Ask: 1-pager feedback</option>
              <option value="intro">Ask: Team intro</option>
            </select>
            <button
              type="button"
              className="btn-secondary"
              disabled={regenerateMutation.isPending}
              onClick={() => regenerateMutation.mutate()}
            >
              {regenerateMutation.isPending ? 'Rewriting…' : 'Regenerate'}
            </button>

            <div className="flex flex-wrap items-center gap-2.5 sm:ml-auto">
              <button
                type="button"
                className="btn-secondary"
                disabled={hasUnsavedChanges || testSendMutation.isPending}
                onClick={() => testSendMutation.mutate()}
              >
                {testSendMutation.isPending ? 'Sending test…' : 'Send test to me'}
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={!draft.lint.ok || hasUnsavedChanges || approveMutation.isPending}
                onClick={() => approveMutation.mutate(false)}
              >
                Approve
              </button>
            </div>
          </div>

          {hasUnsavedChanges && (
            <p className="text-xs font-medium text-[#9F2A1E] px-1">
              You have unsaved edits — click Save &amp; re-verify grounding before approving or
              test-sending.
            </p>
          )}
        </section>

        <aside
          className={`space-y-6 ${mobileTab === 'evidence' ? 'block' : 'hidden lg:block'}`}
        >
          <section className="sheet-panel p-6 space-y-3">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[16px] font-semibold text-ink">
                Where each claim comes from
              </h2>
              <span className="text-[13px] text-ink-muted tabular-nums">
                {draft.lint.wordCount} words
              </span>
            </div>

            <div
              className={`text-xs font-semibold rounded-[12px] px-3 py-2 ${
                draft.lint.ok ? 'bg-[#E3F4EB] text-ok' : 'bg-[#FDECEA] text-[#9F2A1E]'
              }`}
            >
              {draft.lint.ok
                ? '✓ Every claim grounded in profile or verified startup data'
                : '✕ Contains ungrounded claim(s) or banned phrasing — fix before approving'}
            </div>

            <div className="divide-y divide-[#EDF1F6]">
              {groundedClaims.map((claim, idx) => {
                const matchedFacts = claim.factIds
                  .map((id) => factById.get(id))
                  .filter((f): f is NonNullable<typeof f> => Boolean(f));
                const title =
                  matchedFacts.length > 0
                    ? matchedFacts.map((f) => f.value.split('(')[0]?.trim()).join(' · ')
                    : claim.founderFact ?? claim.sentence;
                const sourceText =
                  matchedFacts.length > 0
                    ? matchedFacts
                        .map((f) => `${f.source === 'cv' ? 'Your CV' : 'Your answer'}, ${f.kind}`)
                        .join(' · ')
                    : `${startup.name} verified startup data`;
                const isActive =
                  hoveredClaim?.sentenceIdx === claim.sentenceIdx ||
                  claim.factIds.some((id) => activeFactIds.has(id));

                return (
                  <button
                    key={claim.sentenceIdx}
                    type="button"
                    onMouseEnter={() => setHoveredClaim(claim)}
                    onMouseLeave={() => setHoveredClaim(null)}
                    onClick={() => setHoveredClaim(claim)}
                    className={`w-full flex items-start gap-3 py-3.5 text-left transition-colors duration-200 rounded-[10px] px-1.5 -mx-1.5 ${
                      isActive ? 'bg-[#E6EDF8]/60' : 'hover:bg-paper/60'
                    }`}
                  >
                    <span className="w-[22px] h-[22px] rounded-full bg-stamp text-white text-[12px] font-semibold leading-[22px] text-center shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-ink leading-snug">{title}</div>
                      <div className="text-[13px] text-ink-muted mt-0.5">{sourceText}</div>
                    </div>
                  </button>
                );
              })}

              {ungroundedClaims.map((claim) => (
                <div
                  key={`err-${claim.sentenceIdx}`}
                  onMouseEnter={() => setHoveredClaim(claim)}
                  onMouseLeave={() => setHoveredClaim(null)}
                  className="flex items-start gap-3 py-3.5"
                >
                  <span className="w-[22px] h-[22px] rounded-full bg-[#C0392B] text-white text-[12px] font-semibold leading-[22px] text-center shrink-0">
                    !
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#9F2A1E] leading-snug">
                      Ungrounded claim
                    </div>
                    <div className="text-[13px] text-ink-muted mt-0.5">
                      Not in your facts. Delete this sentence or add a source before approving.
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {draft.lint.errors.length > 0 && (
              <div className="pt-2 border-t border-[#EDF1F6] space-y-1">
                {draft.lint.errors.map((err, i) => (
                  <p key={i} className="text-xs font-medium text-[#9F2A1E]">
                    {err}
                  </p>
                ))}
              </div>
            )}

            {draft.lint.warnings.length > 0 && (
              <div className="pt-2 border-t border-[#EDF1F6] space-y-1">
                {draft.lint.warnings.map((w, i) => (
                  <p key={i} className="text-xs text-ink-muted">
                    Note: {w}
                  </p>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-[#EDF1F6] flex flex-wrap gap-3 text-xs text-ink-muted">
              <span className={draft.lint.wordCount <= 110 ? 'text-ok font-medium' : 'text-[#9F2A1E]'}>
                {draft.lint.wordCount <= 110 ? '✓' : '!'} {draft.lint.wordCount} words (≤ 110)
              </span>
              <span className={draft.lint.askCount === 1 ? 'text-ok font-medium' : ''}>
                {draft.lint.askCount === 1 ? '✓' : '•'} {draft.lint.askCount} ask
              </span>
            </div>
          </section>

          <section className="sheet-panel p-6 space-y-3">
            <h2 className="text-[16px] font-semibold text-ink">About {founderFirstName}</h2>
            <div className="flex items-center gap-2.5 pt-1">
              <StartupBadge name={startup.name} />
              <div>
                <div className="font-semibold text-sm text-ink">{startup.name}</div>
                <div className="text-[13px] text-ink-muted">
                  {startup.stage} · {startup.hqCity}
                </div>
              </div>
            </div>
            <p className="text-[13.5px] text-ink-muted leading-relaxed">{startup.oneLiner}</p>
            {match.reasons.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {match.reasons.slice(0, 3).map((r, i) => (
                  <span key={i} className="status-pill text-xs">
                    {r}
                  </span>
                ))}
              </div>
            )}
            <div className="pt-1">
              <a
                href={founder.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-sm font-medium text-stamp hover:underline"
              >
                Source: {startup.domain} ↗
              </a>
            </div>
          </section>

          {current.followUps && current.followUps.length > 0 && (
            <section className="sheet-panel p-6 space-y-3 text-sm">
              <h2 className="text-[16px] font-semibold text-ink">Follow-up cadence</h2>
              {current.followUps.map((fu) => (
                <details
                  key={fu.day}
                  className="border-t border-[#EDF1F6] pt-3 first:border-t-0 first:pt-0"
                >
                  <summary className="cursor-pointer text-xs font-semibold text-stamp hover:underline">
                    Day {fu.day} follow-up · {fu.subject}
                  </summary>
                  <div className="mt-2.5 space-y-2.5">
                    <div className="text-xs text-ink whitespace-pre-wrap font-serif leading-relaxed bg-paper p-3.5 rounded-[12px]">
                      {fu.body}
                    </div>
                    <button
                      type="button"
                      className="btn-secondary btn-sm text-xs"
                      onClick={() => {
                        navigator.clipboard?.writeText(`Subject: ${fu.subject}\n\n${fu.body}`);
                        setFeedbackMsg(`Copied Day ${fu.day} follow-up.`);
                      }}
                    >
                      Copy Day {fu.day} note
                    </button>
                  </div>
                </details>
              ))}
            </section>
          )}
        </aside>
      </div>
    </div>
  );
}
