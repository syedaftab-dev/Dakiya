import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { PostmarkMark } from '../components/PostmarkMark';

export function PeoplePage() {
  const { id: selectedFounderId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [sector, setSector] = useState('all');
  const [stage, setStage] = useState('all');
  const [city, setCity] = useState('all');
  const [hiring, setHiring] = useState<'all' | 'yes'>('all');
  const [q, setQ] = useState('');
  const [visibleCount, setVisibleCount] = useState(25);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [progress, setProgress] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const meQuery = useQuery({ queryKey: ['auth', 'me'], queryFn: api.me, retry: false });

  useEffect(() => {
    setVisibleCount(25);
  }, [sector, stage, city, hiring, q]);

  const peopleQuery = useQuery({
    queryKey: ['people', sector, stage, city, hiring, q],
    queryFn: () =>
      api.getPeople({
        sector,
        stage,
        city,
        hiring,
        q,
        limit: '400',
      }),
  });

  const detailQuery = useQuery({
    queryKey: ['person', selectedFounderId],
    queryFn: () => api.getPerson(selectedFounderId!),
    enabled: Boolean(selectedFounderId),
  });

  const draftMutation = useMutation({
    mutationFn: async (founderIds: string[]) => {
      setErrorMsg(null);
      await api.generateDraftsStream(
        { founderIds, tone: 'warm', ask: 'call' },
        (info) => {
          setProgress(`Writing ${info.current} of ${info.total} (${info.founderName})…`);
        }
      );
    },
    onSuccess: () => {
      setProgress(null);
      queryClient.invalidateQueries({ queryKey: ['drafts'] });
      navigate('/review');
    },
    onError: (err) => {
      setProgress(null);
      setErrorMsg(err instanceof Error ? err.message : 'Sign in first to draft emails.');
    },
  });

  const data = peopleQuery.data;
  const visibleItems = (data?.items ?? []).slice(0, visibleCount);

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Find the right people</h1>
          <p className="text-sm text-ink-muted">
            {data
              ? `${data.total} founders ${data.hasPersonalizedRanks ? 'ranked for your profile' : 'in directory'} (${data.totalCorpus} verified)`
              : 'Loading verified founders…'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              className="btn-primary"
              disabled={draftMutation.isPending}
              onClick={() => draftMutation.mutate(selectedIds)}
            >
              {progress ?? `Draft ${selectedIds.length} email${selectedIds.length > 1 ? 's' : ''}`}
            </button>
          )}
          {!meQuery.data?.user && (
            <span className="text-xs text-ink-muted">
              Sign in or load Demo account to personalize rank
            </span>
          )}
        </div>
      </div>

      {progress && (
        <div className="sheet-panel px-4 py-2.5 text-sm text-stamp border-stamp/40">
          {progress}
        </div>
      )}
      {errorMsg && <p className="text-sm text-postmark">{errorMsg}</p>}

      <div className="sheet-panel p-3 flex flex-wrap gap-2.5 items-center">
        <input
          type="search"
          aria-label="Search founders, startups, or stack"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search founder, startup, or tech tag…"
          className="flex-1 min-w-[200px] border border-rule rounded-chip px-3 py-1.5 text-sm bg-sheet"
        />
        <select
          aria-label="Filter by sector"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="border border-rule rounded-chip px-2.5 py-1.5 text-sm bg-sheet"
        >
          <option value="all">All sectors</option>
          {data?.facets.sectors.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by stage"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          className="border border-rule rounded-chip px-2.5 py-1.5 text-sm bg-sheet"
        >
          <option value="all">All stages</option>
          {data?.facets.stages.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by city"
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="border border-rule rounded-chip px-2.5 py-1.5 text-sm bg-sheet"
        >
          <option value="all">All cities</option>
          {data?.facets.cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <label className="inline-flex items-center gap-1.5 text-sm text-ink cursor-pointer px-1">
          <input
            type="checkbox"
            checked={hiring === 'yes'}
            onChange={(e) => setHiring(e.target.checked ? 'yes' : 'all')}
          />
          Hiring signal
        </label>
      </div>

      <div className="sheet-panel overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-rule text-ink-muted font-medium">
              <th className="py-2.5 px-3 w-8">
                <span className="sr-only">Select</span>
              </th>
              <th className="py-2.5 px-3 w-16">Rank</th>
              <th className="py-2.5 px-3">Person</th>
              <th className="py-2.5 px-3">Role</th>
              <th className="py-2.5 px-3">Startup</th>
              <th className="py-2.5 px-3">City</th>
              <th className="py-2.5 px-3">Why</th>
              <th className="py-2.5 px-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-ink-muted">
                  No founders match these filters. Loosen the city or sector filter.
                </td>
              </tr>
            )}
            {visibleItems.map((person, index) => (
              <tr
                key={person.id}
                style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
                className="people-row-enter border-b border-rule last:border-b-0 hover:bg-paper/60 transition-colors"
              >
                <td className="py-3 px-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${person.name}`}
                    checked={selectedIds.includes(person.id)}
                    onChange={() => toggleSelection(person.id)}
                  />
                </td>
                <td className="py-3 px-3">
                  <PostmarkMark
                    label={person.rank}
                    tone={person.rank <= 5 ? 'postmark' : 'stamp'}
                    size={32}
                  />
                </td>
                <td className="py-3 px-3 font-medium">
                  <button
                    type="button"
                    onClick={() => navigate(`/people/${person.id}`)}
                    className="text-left hover:text-stamp hover:underline font-medium"
                  >
                    {person.name}
                  </button>
                  {person.college && (
                    <div className="text-xs text-ink-muted font-normal">{person.college}</div>
                  )}
                </td>
                <td className="py-3 px-3 text-ink-muted">{person.role}</td>
                <td className="py-3 px-3">
                  <span className="font-medium">{person.startup.name}</span>
                  <div className="text-xs text-ink-muted">{person.startup.stage}</div>
                </td>
                <td className="py-3 px-3 text-ink-muted">{person.city}</td>
                <td className="py-3 px-3 max-w-xs">
                  <div className="text-ink">{person.reasons[0]}</div>
                  {person.reasons[1] && (
                    <div className="text-xs text-ink-muted">{person.reasons[1]}</div>
                  )}
                  <span
                    className={`inline-block mt-1 text-[11px] px-1.5 py-0.5 rounded-chip border ${
                      person.replyLikelihood === 'high'
                        ? 'border-ok/40 text-ok bg-ok/5'
                        : 'border-rule text-ink-muted'
                    }`}
                  >
                    {person.replyLikelihood === 'high'
                      ? 'Strong reply odds'
                      : person.replyLikelihood === 'medium'
                        ? 'Good fit'
                        : 'Exploratory'}
                  </span>
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap">
                  <button
                    type="button"
                    className="btn-secondary text-xs py-1 px-2.5"
                    onClick={() => draftMutation.mutate([person.id])}
                    disabled={draftMutation.isPending}
                  >
                    Draft email
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {data && visibleItems.length < data.items.length && (
        <div className="flex items-center justify-between text-xs text-ink-muted pt-1">
          <span>
            Showing {visibleItems.length} of {data.items.length} matching founders
          </span>
          <button
            type="button"
            className="btn-secondary text-xs py-1.5 px-3"
            onClick={() => setVisibleCount((c) => c + 25)}
          >
            Show 25 more
          </button>
        </div>
      )}

      {selectedFounderId && (
        <div
          className="fixed inset-0 z-40 bg-ink/25 flex justify-end backdrop-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Founder profile"
        >
          <div className="bg-sheet border-l border-rule w-full max-w-lg h-full overflow-y-auto p-6 space-y-5 drawer-slide">
            <div className="flex items-start justify-between gap-3 border-b border-rule pb-4">
              <div>
                <h2 className="text-xl font-semibold">
                  {detailQuery.data?.founder.name ?? 'Loading…'}
                </h2>
                {detailQuery.data?.founder && (
                  <p className="text-sm text-ink-muted">
                    {detailQuery.data.founder.role}
                    {detailQuery.data.startup ? ` at ${detailQuery.data.startup.name}` : ''}
                  </p>
                )}
              </div>
              <button
                type="button"
                className="btn-secondary text-xs py-1 px-2.5"
                onClick={() => navigate('/people')}
              >
                Close
              </button>
            </div>

            {detailQuery.data && (
              <>
                <div className="space-y-2 text-sm">
                  {detailQuery.data.founder.bio && <p>{detailQuery.data.founder.bio}</p>}
                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div>
                      <span className="text-ink-muted">College: </span>
                      <span>{detailQuery.data.founder.college ?? 'Not listed'}</span>
                    </div>
                    <div>
                      <span className="text-ink-muted">City: </span>
                      <span>{detailQuery.data.founder.city ?? detailQuery.data.startup?.hqCity}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-ink-muted">Prior companies: </span>
                      <span>
                        {detailQuery.data.founder.prevCompanies?.join(', ') || 'Not listed'}
                      </span>
                    </div>
                  </div>
                  <a
                    href={detailQuery.data.founder.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs text-stamp hover:underline"
                  >
                    Verify founder source ↗
                  </a>
                </div>

                {detailQuery.data.startup && (
                  <div className="border-t border-rule pt-4 space-y-2 text-sm">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">{detailQuery.data.startup.name}</h3>
                      <a
                        href={detailQuery.data.startup.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs text-stamp hover:underline"
                      >
                        Startup source ↗
                      </a>
                    </div>
                    <p className="text-ink-muted">{detailQuery.data.startup.oneLiner}</p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {detailQuery.data.startup.techTags.map((tag) => (
                        <span key={tag} className="fact-chip text-xs">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {detailQuery.data.match && (
                  <div className="border-t border-rule pt-4 space-y-2">
                    <h3 className="text-sm font-semibold">Match breakdown</h3>
                    {(
                      [
                        ['Sector fit (30%)', detailQuery.data.match.breakdown.sector],
                        ['Shared background (25%)', detailQuery.data.match.breakdown.background],
                        ['Skills overlap (20%)', detailQuery.data.match.breakdown.skills],
                        ['Stage & hiring (15%)', detailQuery.data.match.breakdown.stage],
                        ['Interests (10%)', detailQuery.data.match.breakdown.interests],
                      ] as const
                    ).map(([label, val]) => (
                      <div key={label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{label}</span>
                          <span>{Math.round(val * 100)}%</span>
                        </div>
                        <div className="h-1.5 bg-paper rounded-chip overflow-hidden">
                          <div
                            className="h-full bg-stamp transition-all duration-300"
                            style={{ width: `${Math.round(val * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {detailQuery.data.emailCandidates.length > 0 && (
                  <div className="border-t border-rule pt-4 space-y-2">
                    <h3 className="text-sm font-semibold">
                      Email pattern candidates (unverified — never auto-emailed)
                    </h3>
                    <div className="space-y-1 text-xs">
                      {detailQuery.data.emailCandidates.slice(0, 3).map((c) => (
                        <div key={c.id} className="flex justify-between text-ink-muted">
                          <code>{c.address}</code>
                          <span>{c.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-rule pt-4 flex justify-end">
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={draftMutation.isPending}
                    onClick={() => draftMutation.mutate([detailQuery.data.founder.id])}
                  >
                    Draft grounded email
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
