import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Avatar, StartupBadge } from '../components/Avatar';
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
    <div className="space-y-5 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-bold tracking-[-0.01em] text-ink">
            Find the right people
          </h1>
          <p className="text-[15px] text-ink-muted mt-1">
            {data ? (
              <>
                <strong className="font-semibold text-ink">{data.total}</strong> founders{' '}
                {data.hasPersonalizedRanks ? 'ranked for your profile' : 'in directory'} (
                {data.totalCorpus} verified). Each one links to its source.
              </>
            ) : (
              'Loading verified founders…'
            )}
          </p>
        </div>

        {!meQuery.data?.user && (
          <span className="text-xs font-medium text-ink-muted bg-sheet border border-rule rounded-full px-3.5 py-1.5">
            Sign in or open Demo account to personalize rank
          </span>
        )}
      </div>

      {progress && (
        <div className="sheet-panel px-4 py-3 text-sm font-medium text-stamp bg-[#E6EDF8] border-[#DCE8FB]">
          {progress}
        </div>
      )}
      {errorMsg && (
        <p className="text-sm font-medium text-[#9F2A1E] bg-[#FDECEA] rounded-[12px] px-4 py-3">
          {errorMsg}
        </p>
      )}

      <div className="flex flex-wrap gap-2.5 items-center">
        <input
          type="search"
          aria-label="Search founders, startups, or stack"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search founder, startup or tech"
          className="input-field flex-1 min-w-[220px]"
        />
        <select
          aria-label="Filter by sector"
          value={sector}
          onChange={(e) => setSector(e.target.value)}
          className="input-field"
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
          className="input-field"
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
          className="input-field"
        >
          <option value="all">All cities</option>
          {data?.facets.cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <button
          type="button"
          aria-pressed={hiring === 'yes'}
          aria-label="Hiring signal"
          onClick={() => setHiring(hiring === 'yes' ? 'all' : 'yes')}
          className={`btn-secondary min-h-[46px] px-5 text-sm ${
            hiring === 'yes'
              ? 'bg-[#E6EDF8] text-stamp shadow-[inset_0_0_0_1px_#1F5FBF]'
              : ''
          }`}
        >
          Hiring now
        </button>
      </div>

      <div className="sheet-panel overflow-x-auto pt-2">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="text-ink-muted text-[13px] font-medium">
              <th className="py-3 pl-5 pr-2 w-10">
                <span className="sr-only">Select</span>
              </th>
              <th className="py-3 px-3 w-16">Rank</th>
              <th className="py-3 px-3">Person</th>
              <th className="py-3 px-3">Role</th>
              <th className="py-3 px-3">Startup</th>
              <th className="py-3 px-3">Connection</th>
              <th className="py-3 pl-3 pr-5 text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {data?.items.length === 0 && (
              <tr>
                <td colSpan={7} className="py-12 text-center text-ink-muted border-t border-[#EDF1F6]">
                  No founders match these filters. Loosen the city or sector filter.
                </td>
              </tr>
            )}
            {visibleItems.map((person, index) => {
              const reasonText = person.reasons[0] ?? (person.replyLikelihood === 'high' ? 'Strong fit' : 'Verified');
              const isAlumniMatch =
                person.replyLikelihood === 'high' || /alum|college|iiit|iit|nit|bits/i.test(reasonText);
              return (
                <tr
                  key={person.id}
                  style={{ animationDelay: `${Math.min(index, 12) * 18}ms` }}
                  className="people-row-enter border-t border-[#EDF1F6] hover:bg-[#F8FAFC] transition-colors duration-200"
                >
                  <td className="py-4 pl-5 pr-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${person.name}`}
                      checked={selectedIds.includes(person.id)}
                      onChange={() => toggleSelection(person.id)}
                      className="w-4 h-4 rounded accent-[#1F5FBF] cursor-pointer"
                    />
                  </td>
                  <td className="py-4 px-3">
                    <PostmarkMark
                      label={person.rank}
                      tone={person.rank <= 5 ? 'postmark' : 'stamp'}
                      size={30}
                    />
                  </td>
                  <td className="py-4 px-3">
                    <div className="flex items-center gap-3">
                      <Avatar name={person.name} toneIndex={index} />
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate(`/people/${person.id}`)}
                          className="text-left font-semibold text-ink hover:text-stamp transition-colors duration-200"
                        >
                          {person.name}
                        </button>
                        {person.college && (
                          <div className="text-xs text-ink-muted">{person.college}</div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-3 text-ink">{person.role}</td>
                  <td className="py-4 px-3">
                    <div className="flex items-center gap-2">
                      <StartupBadge name={person.startup.name} />
                      <div>
                        <div className="font-medium text-ink">{person.startup.name}</div>
                        <div className="text-xs text-ink-muted">
                          {person.startup.stage} · {person.city}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-4 px-3 max-w-xs">
                    <span
                      className={`status-pill ${isAlumniMatch ? 'status-pill-ok' : ''}`}
                      title={person.reasons.join(' · ')}
                    >
                      {reasonText}
                    </span>
                    {person.reasons[1] && (
                      <div className="text-xs text-ink-muted mt-1">{person.reasons[1]}</div>
                    )}
                  </td>
                  <td className="py-4 pl-3 pr-5 text-right whitespace-nowrap">
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      onClick={() => draftMutation.mutate([person.id])}
                      disabled={draftMutation.isPending}
                    >
                      Draft email
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {data && visibleItems.length < data.items.length && (
          <div className="flex items-center justify-between text-xs text-ink-muted px-6 py-4 border-t border-[#EDF1F6]">
            <span>
              Showing {visibleItems.length} of {data.items.length} matching founders
            </span>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => setVisibleCount((c) => c + 25)}
            >
              Show 25 more
            </button>
          </div>
        )}
      </div>

      {selectedIds.length > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 sheet-panel rounded-full pl-6 pr-2.5 py-2 flex items-center gap-4 border border-rule max-w-[92vw]">
          <b className="text-sm font-semibold text-ink whitespace-nowrap">
            {selectedIds.length} selected
          </b>
          <span className="text-[13.5px] text-ink-muted hidden sm:inline whitespace-nowrap">
            Drafts take about a minute
          </span>
          <button
            type="button"
            className="btn-primary whitespace-nowrap"
            disabled={draftMutation.isPending}
            onClick={() => draftMutation.mutate(selectedIds)}
          >
            {progress ?? `Draft ${selectedIds.length} email${selectedIds.length > 1 ? 's' : ''}`}
          </button>
        </div>
      )}

      {selectedFounderId && (
        <div
          className="fixed inset-0 z-40 bg-ink/30 flex justify-end backdrop-fade"
          role="dialog"
          aria-modal="true"
          aria-label="Founder profile"
        >
          <div className="bg-sheet border-l border-rule w-full max-w-lg h-full overflow-y-auto p-6 sm:p-7 space-y-5 drawer-slide">
            <div className="flex items-start justify-between gap-3 border-b border-[#EDF1F6] pb-4">
              <div className="flex items-center gap-3.5">
                {detailQuery.data?.founder && (
                  <Avatar name={detailQuery.data.founder.name} size="lg" />
                )}
                <div>
                  <h2 className="text-xl font-semibold text-ink">
                    {detailQuery.data?.founder.name ?? 'Loading…'}
                  </h2>
                  {detailQuery.data?.founder && (
                    <p className="text-sm text-ink-muted">
                      {detailQuery.data.founder.role}
                      {detailQuery.data.startup ? ` at ${detailQuery.data.startup.name}` : ''}
                    </p>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => navigate('/people')}
              >
                Close
              </button>
            </div>

            {detailQuery.data && (
              <>
                <div className="space-y-3 text-sm">
                  {detailQuery.data.founder.bio && (
                    <p className="text-ink leading-relaxed">{detailQuery.data.founder.bio}</p>
                  )}
                  <div className="grid grid-cols-2 gap-3 bg-paper rounded-[12px] p-3.5 text-xs">
                    <div>
                      <span className="text-ink-muted block">College</span>
                      <span className="font-semibold text-ink">
                        {detailQuery.data.founder.college ?? 'Not listed'}
                      </span>
                    </div>
                    <div>
                      <span className="text-ink-muted block">City</span>
                      <span className="font-semibold text-ink">
                        {detailQuery.data.founder.city ?? detailQuery.data.startup?.hqCity}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-ink-muted block">Prior companies</span>
                      <span className="font-semibold text-ink">
                        {detailQuery.data.founder.prevCompanies?.join(', ') || 'Not listed'}
                      </span>
                    </div>
                  </div>
                  <a
                    href={detailQuery.data.founder.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-block text-xs font-medium text-stamp hover:underline"
                  >
                    Verify founder source ↗
                  </a>
                </div>

                {detailQuery.data.startup && (
                  <div className="border-t border-[#EDF1F6] pt-4 space-y-2.5 text-sm">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <StartupBadge name={detailQuery.data.startup.name} />
                        <h3 className="font-semibold text-ink">{detailQuery.data.startup.name}</h3>
                      </div>
                      <a
                        href={detailQuery.data.startup.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-medium text-stamp hover:underline"
                      >
                        Startup source ↗
                      </a>
                    </div>
                    <p className="text-ink-muted leading-relaxed">
                      {detailQuery.data.startup.oneLiner}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {detailQuery.data.startup.techTags.map((tag) => (
                        <span key={tag} className="status-pill text-xs">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {detailQuery.data.match && (
                  <div className="border-t border-[#EDF1F6] pt-4 space-y-2.5">
                    <h3 className="text-sm font-semibold text-ink">Match breakdown</h3>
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
                          <span className="text-ink-muted">{label}</span>
                          <span className="font-semibold text-ink">{Math.round(val * 100)}%</span>
                        </div>
                        <div className="h-1.5 bg-paper rounded-full overflow-hidden">
                          <div
                            className="h-full bg-stamp rounded-full transition-all duration-300"
                            style={{ width: `${Math.round(val * 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {detailQuery.data.emailCandidates.length > 0 && (
                  <div className="border-t border-[#EDF1F6] pt-4 space-y-2">
                    <h3 className="text-sm font-semibold text-ink">
                      Email pattern candidates (unverified — never auto-emailed)
                    </h3>
                    <div className="bg-paper rounded-[12px] p-3 space-y-1.5 text-xs">
                      {detailQuery.data.emailCandidates.slice(0, 3).map((c) => (
                        <div key={c.id} className="flex justify-between text-ink-muted">
                          <code className="text-ink font-medium">{c.address}</code>
                          <span>{c.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="border-t border-[#EDF1F6] pt-4 flex justify-end">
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
