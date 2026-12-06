import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DraftStatus } from '@dakiya/shared';
import { api } from '../lib/api';
import { Avatar, StartupBadge } from '../components/Avatar';

const STATUS_OPTIONS: Array<{ value: DraftStatus; label: string }> = [
  { value: 'draft', label: 'Drafted' },
  { value: 'approved', label: 'Approved' },
  { value: 'test_sent', label: 'Test-sent' },
  { value: 'sent', label: 'Sent (manual)' },
  { value: 'replied', label: 'Replied' },
  { value: 'call_booked', label: 'Call booked' },
  { value: 'no_reply', label: 'No reply' },
  { value: 'closed', label: 'Closed' },
];

export function PipelinePage() {
  const queryClient = useQueryClient();
  const [notesById, setNotesById] = useState<Record<string, string>>({});

  const pipelineQuery = useQuery({
    queryKey: ['pipeline'],
    queryFn: api.getPipeline,
  });

  useEffect(() => {
    if (!pipelineQuery.data?.items) return;
    setNotesById((prev) => {
      const next = { ...prev };
      for (const row of pipelineQuery.data.items) {
        if (next[row.draftId] === undefined && row.latestNote) {
          next[row.draftId] = row.latestNote;
        }
      }
      return next;
    });
  }, [pipelineQuery.data]);

  const updateStatusMutation = useMutation({
    mutationFn: (vars: {
      draftId: string;
      status: DraftStatus;
      note?: string;
      nextFollowUpAt?: string | null;
    }) => api.updateDraftStatus(vars.draftId, vars.status, vars.note, vars.nextFollowUpAt),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pipeline'] });
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
    },
  });

  if (pipelineQuery.isLoading) {
    return <p className="text-sm text-ink-muted py-6">Loading outreach pipeline…</p>;
  }

  if (pipelineQuery.isError) {
    return (
      <div className="sheet-panel max-w-xl mx-auto p-7 space-y-3">
        <h1 className="text-xl font-bold text-ink">Sign in to view your pipeline</h1>
        <p className="text-sm text-ink-muted">
          Track drafted, test-sent, and manually sent founder letters in one place.
        </p>
      </div>
    );
  }

  const data = pipelineQuery.data;
  const counts = data?.counts ?? {};
  const total = data?.items.length ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-bold tracking-[-0.01em] text-ink">Track outreach</h1>
          <p className="text-[15px] text-ink-muted mt-1">
            Dakiya never sends cold emails to founders automatically — mark letters as sent after
            you send them from your own mailbox.
          </p>
        </div>

        <div className="sheet-panel px-5 py-3 flex flex-wrap items-center gap-4 text-xs text-ink-muted tabular-nums">
          <span>
            Total <strong className="text-ink ml-1">{total}</strong>
          </span>
          <span className="text-rule">|</span>
          <span>
            Drafted <strong className="text-ink ml-1">{counts.draft ?? 0}</strong>
          </span>
          <span>
            Test-sent <strong className="text-ink ml-1">{counts.test_sent ?? 0}</strong>
          </span>
          <span>
            Sent <strong className="text-ink ml-1">{counts.sent ?? 0}</strong>
          </span>
          <span>
            Replied <strong className="text-ok ml-1">{counts.replied ?? 0}</strong>
          </span>
          <span>
            Calls <strong className="text-ok ml-1">{counts.call_booked ?? 0}</strong>
          </span>
        </div>
      </div>

      <div className="sheet-panel overflow-x-auto pt-2">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="text-ink-muted text-[13px] font-medium">
              <th className="py-3 pl-5 pr-3">Founder</th>
              <th className="py-3 px-3">Startup</th>
              <th className="py-3 px-3">Subject</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3">Next follow-up</th>
              <th className="py-3 px-3">Note</th>
              <th className="py-3 pl-3 pr-5 text-right">Quick action</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={7} className="py-12 text-center text-ink-muted border-t border-[#EDF1F6]">
                  No outreach rows yet.{' '}
                  <Link to="/people" className="text-stamp font-medium hover:underline">
                    Pick founders to draft
                  </Link>
                  .
                </td>
              </tr>
            )}
            {data?.items.map((row, index) => (
              <tr
                key={row.draftId}
                className="border-t border-[#EDF1F6] hover:bg-[#F8FAFC] transition-colors duration-200"
              >
                <td className="py-4 pl-5 pr-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={row.founder.name} toneIndex={index} />
                    <div>
                      <div className="font-semibold text-ink">{row.founder.name}</div>
                      <div className="text-xs text-ink-muted">{row.founder.role}</div>
                    </div>
                  </div>
                </td>
                <td className="py-4 px-3">
                  <div className="flex items-center gap-2">
                    <StartupBadge name={row.startup.name} />
                    <div>
                      <div className="font-medium text-ink">{row.startup.name}</div>
                      <div className="text-xs text-ink-muted">{row.startup.hqCity}</div>
                    </div>
                  </div>
                </td>
                <td className="py-4 px-3 max-w-xs truncate text-ink">{row.subject}</td>
                <td className="py-4 px-3">
                  <select
                    aria-label={`Status for ${row.founder.name}`}
                    value={row.status}
                    onChange={(e) =>
                      updateStatusMutation.mutate({
                        draftId: row.draftId,
                        status: e.target.value as DraftStatus,
                        note: notesById[row.draftId],
                      })
                    }
                    className="input-field min-h-[38px] px-2.5 text-xs"
                  >
                    {STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-4 px-3 text-xs text-ink-muted">
                  <input
                    type="date"
                    aria-label={`Follow-up date for ${row.founder.name}`}
                    value={row.nextFollowUpAt ? row.nextFollowUpAt.slice(0, 10) : ''}
                    onChange={(e) =>
                      updateStatusMutation.mutate({
                        draftId: row.draftId,
                        status: row.status,
                        nextFollowUpAt: e.target.value
                          ? new Date(`${e.target.value}T09:00:00Z`).toISOString()
                          : null,
                      })
                    }
                    className="input-field min-h-[38px] px-2.5 text-xs"
                  />
                </td>
                <td className="py-4 px-3">
                  <input
                    type="text"
                    aria-label={`Note for ${row.founder.name}`}
                    value={notesById[row.draftId] ?? ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [row.draftId]: e.target.value }))
                    }
                    onBlur={() => {
                      const val = (notesById[row.draftId] ?? '').trim();
                      if (val && val !== (row.latestNote ?? '')) {
                        updateStatusMutation.mutate({
                          draftId: row.draftId,
                          status: row.status,
                          note: val,
                        });
                      }
                    }}
                    placeholder="Add note…"
                    className="input-field min-h-[38px] px-2.5 text-xs w-40"
                  />
                </td>
                <td className="py-4 pl-3 pr-5 text-right whitespace-nowrap">
                  {row.status !== 'sent' && row.status !== 'replied' && row.status !== 'call_booked' ? (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() =>
                        updateStatusMutation.mutate({
                          draftId: row.draftId,
                          status: 'sent',
                          note: notesById[row.draftId] || 'Marked as sent manually',
                          nextFollowUpAt: new Date(
                            Date.now() + 5 * 24 * 60 * 60 * 1000
                          ).toISOString(),
                        })
                      }
                    >
                      Mark as sent
                    </button>
                  ) : (
                    <Link
                      to={`/review?draft=${row.draftId}`}
                      className="text-sm font-medium text-stamp hover:underline"
                    >
                      Open letter
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
