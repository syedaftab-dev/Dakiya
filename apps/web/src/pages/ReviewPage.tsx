import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ClaimEntry, DraftAsk, DraftTone } from '@dakiya/shared';
import { api } from '../lib/api';
import { PostmarkMark } from '../components/PostmarkMark';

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
      <div className="sheet-panel max-w-xl mx-auto p-6 space-y-3">
        <h1 className="text-xl font-semibold">Sign in to review drafts</h1>
        <p className="text-sm text-ink-muted">
          Use the Demo account button above or sign in, then pick founders from People to draft.
        </p>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="sheet-panel max-w-xl mx-auto p-6 space-y-3">
        <h1 className="text-xl font-semibold">No drafts in your queue yet</h1>
        <p className="text-sm text-ink-muted">
          Select one or more founders on the People screen and click Draft email.
        </p>
        <Link to="/people" className="btn-primary inline-block no-underline">
          Browse ranked founders →
        </Link>
      </div>
    );
  }

  const { draft, match, founder, startup, facts } = current;
  const hasUnsavedChanges = subject !== draft.subject || body !== draft.body;
  const relevantFacts = facts.filter((f) =>
    draft.claims.some((c) => c.factIds.includes(f.id))
  );
  const displayFacts = relevantFacts.length > 0 ? relevantFacts : facts.slice(0, 6);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <PostmarkMark label={match.rank} tone="postmark" size={34} />
          <div>
            <h1 className="text-xl font-semibold">
              {founder.name} · {startup.name}
            </h1>
            <p className="text-xs text-ink-muted">
              {founder.role} · {startup.hqCity} · Status: <span className="font-medium text-ink">{draft.status}</span>
            </p>
          </div>
        </div>

        <div className="flex lg:hidden border border-rule rounded-chip overflow-hidden">
          <button
            type="button"
            className={`px-3 py-1 text-sm ${mobileTab === 'evidence' ? 'bg-sheet font-medium' : 'bg-paper text-ink-muted'}`}
            onClick={() => setMobileTab('evidence')}
          >
            Evidence
          </button>
          <button
            type="button"
            className={`px-3 py-1 text-sm ${mobileTab === 'letter' ? 'bg-sheet font-medium' : 'bg-paper text-ink-muted'}`}
            onClick={() => setMobileTab('letter')}
          >
            Letter
          </button>
        </div>
      </div>

      {feedbackMsg && (
        <div className="sheet-panel px-4 py-2.5 text-sm text-ok border-ok/40 flex flex-wrap items-center justify-between gap-2">
          <span>{feedbackMsg}</span>
          {mailpitPreviewUrl && (
            <a
              href={mailpitPreviewUrl}
              target="_blank"
              rel="noreferrer"
              className="text-stamp font-medium hover:underline shrink-0"
            >
              Open Mailpit inbox ↗
            </a>
          )}
        </div>
      )}
      {errorMsg && (
        <div className="sheet-panel px-4 py-2 text-sm text-postmark border-postmark/40">
          {errorMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <aside
          className={`lg:col-span-5 space-y-4 ${
            mobileTab === 'evidence' ? 'block' : 'hidden lg:block'
          }`}
        >
          <section className="sheet-panel p-4 space-y-2.5">
            <h2 className="text-sm font-semibold">Why this person</h2>
            <ul className="text-sm text-ink-muted space-y-1 list-disc pl-4">
              {match.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </section>

          <section className="sheet-panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Evidence (hover to highlight)</h2>
              <span className="text-xs text-ink-muted">Your verified facts</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {displayFacts.map((fact) => {
                const isActive = activeFactIds.has(fact.id);
                return (
                  <button
                    key={fact.id}
                    type="button"
                    onMouseEnter={() => setHoveredFactId(fact.id)}
                    onMouseLeave={() => setHoveredFactId(null)}
                    className={`fact-chip text-left ${isActive ? 'fact-chip-active' : ''}`}
                  >
                    <span>{fact.value.split('(')[0]?.trim()}</span>
                    <span className="text-[11px] text-stamp">
                      ← {fact.source === 'cv' ? 'CV' : 'You said'}
                    </span>
                  </button>
                );
              })}
              {hoveredClaim?.founderFact && (
                <div className="fact-chip fact-chip-active w-full justify-between">
                  <span className="truncate">{hoveredClaim.founderFact}</span>
                  <span className="text-[11px] text-stamp shrink-0">← them</span>
                </div>
              )}
            </div>
          </section>

          <section className="sheet-panel p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">About them</h2>
              <a
                href={founder.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-stamp hover:underline"
              >
                Source ↗
              </a>
            </div>
            <p className="text-xs text-ink-muted">{startup.oneLiner}</p>
            <div className="text-xs text-ink-muted">
              {founder.college && <span>College: {founder.college} · </span>}
              <span>Stage: {startup.stage}</span>
            </div>
          </section>

          <section className="sheet-panel p-4 space-y-2 text-sm">
            <h2 className="font-semibold">Checks</h2>
            <ul className="space-y-1 text-xs">
              <li className={draft.lint.wordCount <= 110 ? 'text-ok' : 'text-postmark'}>
                {draft.lint.wordCount <= 110 ? '✓' : '!'} {draft.lint.wordCount} words (target ≤ 110)
              </li>
              <li className={draft.lint.askCount === 1 ? 'text-ok' : 'text-ink-muted'}>
                {draft.lint.askCount === 1 ? '✓' : '•'} {draft.lint.askCount} ask
              </li>
              <li className={draft.lint.ok ? 'text-ok' : 'text-postmark font-medium'}>
                {draft.lint.ok
                  ? '✓ Every claim grounded in profile or verified startup data'
                  : '✕ Contains ungrounded claim(s) or banned phrasing — fix before approving'}
              </li>
            </ul>
            {draft.lint.errors.map((err, i) => (
              <p key={i} className="text-xs text-postmark pt-1">
                {err}
              </p>
            ))}
            {draft.lint.warnings.map((w, i) => (
              <p key={i} className="text-xs text-ink-muted pt-0.5">
                Note: {w}
              </p>
            ))}
          </section>

          {current.followUps && current.followUps.length > 0 && (
            <section className="sheet-panel p-4 space-y-2.5 text-sm">
              <h2 className="font-semibold">Follow-up cadence</h2>
              {current.followUps.map((fu) => (
                <details
                  key={fu.day}
                  className="border-t border-rule pt-2.5 first:border-t-0 first:pt-0"
                >
                  <summary className="cursor-pointer text-xs font-medium text-stamp hover:underline">
                    Day {fu.day} follow-up · {fu.subject}
                  </summary>
                  <div className="mt-2 space-y-2">
                    <div className="text-xs text-ink-muted whitespace-pre-wrap font-serif leading-relaxed bg-paper p-3 rounded-chip border border-rule">
                      {fu.body}
                    </div>
                    <button
                      type="button"
                      className="btn-secondary text-xs py-1 px-2"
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

        <section
          className={`lg:col-span-7 space-y-4 ${
            mobileTab === 'letter' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="sheet-panel p-3 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs text-ink-muted flex-1 flex items-center gap-2 min-w-[220px]">
              <span className="font-medium text-ink">Subject</span>
              <input
                type="text"
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setEditMode(true);
                }}
                className="flex-1 border border-rule rounded-chip px-2.5 py-1 text-sm text-ink bg-sheet"
              />
            </label>
            <button
              type="button"
              className="btn-secondary text-xs py-1 px-2.5"
              onClick={() => setEditMode((v) => !v)}
            >
              {editMode ? 'Inspect claims' : 'Edit letter'}
            </button>
          </div>

          <div className="letter-sheet">
            {editMode ? (
              <div className="space-y-3">
                <textarea
                  aria-label="Edit email letter body"
                  rows={12}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full border border-rule rounded-chip p-3 letter-prose text-base bg-paper"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-sm"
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
                    className="btn-primary text-sm"
                    disabled={saveEditMutation.isPending}
                    onClick={() => saveEditMutation.mutate()}
                  >
                    {saveEditMutation.isPending ? 'Checking…' : 'Save & re-verify grounding'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="letter-prose space-y-3">
                {draft.claims.map((claim) => {
                  const hasHighlight =
                    claim.factIds.some((id) => activeFactIds.has(id)) ||
                    hoveredClaim?.sentenceIdx === claim.sentenceIdx;

                  if (!claim.grounded) {
                    return (
                      <p key={claim.sentenceIdx}>
                        <span
                          className="claim-ungrounded"
                          title={claim.reason ?? 'Not in your profile or theirs'}
                          onMouseEnter={() => setHoveredClaim(claim)}
                          onMouseLeave={() => setHoveredClaim(null)}
                        >
                          {claim.sentence}
                        </span>
                        <span className="block font-sans text-xs text-postmark mt-1">
                          {claim.reason ?? 'Not in your profile or theirs'}
                        </span>
                      </p>
                    );
                  }

                  const isGroundedClaim = claim.factIds.length > 0 || Boolean(claim.founderFact);
                  return (
                    <p key={claim.sentenceIdx}>
                      {isGroundedClaim ? (
                        <span
                          className={`claim-grounded ${hasHighlight ? 'claim-active' : ''}`}
                          onMouseEnter={() => setHoveredClaim(claim)}
                          onMouseLeave={() => setHoveredClaim(null)}
                          onClick={() => setHoveredClaim(claim)}
                        >
                          {claim.sentence}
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

          <div className="sheet-panel p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Draft tone"
                value={tone}
                onChange={(e) => setTone(e.target.value as DraftTone)}
                className="border border-rule rounded-chip px-2 py-1.5 text-sm bg-sheet"
              >
                <option value="warm">Tone: Warm</option>
                <option value="direct">Tone: Direct</option>
                <option value="formal">Tone: Formal</option>
              </select>
              <select
                aria-label="Draft ask"
                value={ask}
                onChange={(e) => setAsk(e.target.value as DraftAsk)}
                className="border border-rule rounded-chip px-2 py-1.5 text-sm bg-sheet"
              >
                <option value="call">Ask: 15-min call</option>
                <option value="feedback">Ask: 1-pager feedback</option>
                <option value="intro">Ask: Team intro</option>
              </select>
              <button
                type="button"
                className="btn-secondary text-sm"
                disabled={regenerateMutation.isPending}
                onClick={() => regenerateMutation.mutate()}
              >
                {regenerateMutation.isPending ? 'Rewriting…' : 'Regenerate'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn-secondary text-sm"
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
                className="btn-primary text-sm"
                disabled={!draft.lint.ok || hasUnsavedChanges || approveMutation.isPending}
                onClick={() => approveMutation.mutate(false)}
              >
                Approve
              </button>
              <button
                type="button"
                className="btn-secondary text-sm"
                disabled={hasUnsavedChanges || testSendMutation.isPending}
                onClick={() => testSendMutation.mutate()}
              >
                {testSendMutation.isPending ? 'Sending test…' : 'Send test to me'}
              </button>
            </div>
          </div>

          {hasUnsavedChanges && (
            <p className="text-xs text-postmark px-1">
              You have unsaved edits — click Save &amp; re-verify grounding before approving or
              test-sending.
            </p>
          )}

          <div className="sheet-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-secondary text-xs py-1 px-2"
                disabled={activeIndex === 0}
                onClick={() => {
                  setFeedbackMsg(null);
                  setErrorMsg(null);
                  setMailpitPreviewUrl(null);
                  setActiveIndex((i) => Math.max(0, i - 1));
                }}
              >
                ← Prev (K)
              </button>
              <span>
                Draft {activeIndex + 1} of {items.length}
              </span>
              <button
                type="button"
                className="btn-secondary text-xs py-1 px-2"
                disabled={activeIndex >= items.length - 1}
                onClick={() => {
                  setFeedbackMsg(null);
                  setErrorMsg(null);
                  setMailpitPreviewUrl(null);
                  setActiveIndex((i) => Math.min(items.length - 1, i + 1));
                }}
              >
                Next (J) →
              </button>
            </div>
            <button
              type="button"
              className="text-stamp font-medium hover:underline disabled:opacity-40"
              disabled={!draft.lint.ok || approveMutation.isPending}
              onClick={() => approveMutation.mutate(true)}
            >
              Approve &amp; next (A)
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
