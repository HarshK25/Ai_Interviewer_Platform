import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Play, Search, Trash2 } from 'lucide-react';
import { api, InterviewSessionSummary } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { Badge, Button, Card, PageMotion, Skeleton } from '@/components/ui/Primitives';

const FILTERS = ['all', 'completed', 'pending', 'active', 'aborted'] as const;

export function HistoryPage() {
  const navigate = useNavigate();
  const { setActiveSession } = useAuth();
  const { notify } = useToast();

  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const [query, setQuery] = useState('');

  const load = () => {
    setLoading(true);
    api
      .listSessions()
      .then((list) => setSessions(list))
      .catch(() => { })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = sessions.filter((s) => {
    const matchFilter = filter === 'all' || s.status === filter;
    const matchQuery = !query || (s.target_role || '').toLowerCase().includes(query.toLowerCase());
    return matchFilter && matchQuery;
  });

  const handleLaunch = async (s: InterviewSessionSummary) => {
    document.documentElement.requestFullscreen?.().catch(() => { });
    try {
      const started = await api.startInterview(s.id);
      setActiveSession(started);
      navigate(`/interview/${s.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to start session.', 'error');
    }
  };

  const handleAbort = async (id: string) => {
    try {
      await api.abortInterview(id);
      notify('Session marked as aborted.', 'info');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Abort failed.', 'error');
    }
  };

  const handlePdf = async (id: string) => {
    try {
      await api.downloadPdf(id);
      notify('Scorecard PDF downloaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'PDF download failed.', 'error');
    }
  };

  return (
    <PageMotion className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="t-h2">Interview history</h1>
          <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
            Review past scorecards, download PDF reports, or resume pending rounds.
          </p>
        </div>
        <Button onClick={() => navigate('/setup')} arrow>
          Start mock interview
        </Button>
      </div>

      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative max-w-sm w-full">
          <Search className="h-4 w-4 text-[var(--p-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by role…"
            className="ts-input pl-10 h-11"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`h-9 px-3.5 rounded-full border text-[13px] font-medium capitalize transition-colors ${filter === f
                ? 'border-[var(--p-accent)] bg-[var(--p-accent)] text-[var(--p-accent-ink)]'
                : 'border-[var(--p-line)] text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)]'
                }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <Card>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-[15px] text-[var(--p-muted)]">
            No interview sessions match your filter.
          </div>
        ) : (
          <div className="ts-rows">
            {filtered.map((s) => {
              const badgeVar =
                s.status === 'completed'
                  ? 'ok'
                  : s.status === 'active'
                    ? 'accent'
                    : s.status === 'aborted'
                      ? 'bad'
                      : 'warn';
              return (
                <div
                  key={s.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-[16px] font-medium text-[var(--p-ink)] truncate">
                      {s.target_role || 'Technical mock interview'}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px] font-mono text-[var(--p-muted)]">
                      <span>{new Date(s.created_at).toLocaleString()}</span>
                      <span>{s.num_questions} questions</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    {s.overall_score != null && (
                      <span className="font-mono text-[16px] font-medium tabular">
                        {s.overall_score.toFixed(1)}
                        <span className="text-[13px] text-[var(--p-muted)]"> / 10</span>
                      </span>
                    )}
                    <Badge variant={badgeVar}>{s.status}</Badge>

                    {s.status === 'completed' && (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => navigate(`/scorecard/${s.id}`)}>
                          Open scorecard
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handlePdf(s.id)} aria-label="Download PDF">
                          <Download className="h-4 w-4" />
                        </Button>
                      </>
                    )}

                    {(s.status === 'pending' || s.status === 'active') && (
                      <>
                        <Button size="sm" onClick={() => handleLaunch(s)}>
                          <Play className="h-3.5 w-3.5" />
                          Launch
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleAbort(s.id)} aria-label="Abort session">
                          <Trash2 className="h-4 w-4 text-[var(--p-bad)]" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </PageMotion>
  );
}
