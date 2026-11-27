import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, FileText, FileUp, Plus } from 'lucide-react';
import { api, DashboardStats, InterviewSessionSummary, ResumeSummary } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { greetingForHour } from '@/lib/utils';
import { AnimatedCounter, Badge, Button, Card, PageMotion, Skeleton } from '@/components/ui/Primitives';
import { TasteEffect } from '@/components/taste/TasteEffect';

const SAND_PALETTE = {
  bg: '#d9ccb7',
  surface: '#e9e0d2',
  ink: '#2a2622',
  muted: '#6f675c',
  accent: '#a8794a',
};

export function DashboardPage() {
  const { user, setActiveSession } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);
  const [resumes, setResumes] = useState<ResumeSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    Promise.all([
      api.dashboardStats().catch(() => null),
      api.listSessions().catch(() => []),
      api.listResumes().catch(() => []),
    ]).then(([st, sess, res]) => {
      if (!mounted) return;
      setStats(st);
      setSessions(sess || []);
      setResumes(res || []);
      setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const completed = sessions.filter((s) => s.status === 'completed');
  const todayStr = new Date().toDateString();
  const todayCount = sessions.filter((s) => new Date(s.created_at).toDateString() === todayStr).length;

  const avgScore =
    stats?.average_score ??
    (completed.length
      ? completed.reduce((acc, s) => acc + (s.overall_score || 0), 0) / completed.length
      : 0);
  const bestScore =
    stats?.best_score ??
    (completed.length ? Math.max(...completed.map((s) => s.overall_score || 0)) : 0);

  const chartData = [...completed]
    .reverse()
    .slice(-10)
    .map((s, idx) => ({
      name: `S${idx + 1}`,
      role: s.target_role || 'Mock',
      score: Number((s.overall_score || 0).toFixed(1)),
    }));

  const latestResume = resumes[0];
  const firstName = user?.full_name?.split(' ')[0] || 'there';

  const coachingNote =
    completed.length === 0
      ? 'Upload your resume and run your first 5-question round to establish a four-dimension baseline.'
      : avgScore >= 7.5
        ? 'Your scores are consistently above 7.5. Paste a specific job description on your next session to practice deeper architecture trade-offs.'
        : avgScore >= 5.5
          ? 'Solid foundation. Structure answers around concrete constraints, failure modes, and measurable outcomes to lift technical depth.'
          : 'Enable Fresher Mode and slow down on core concepts. Aim for one concrete project example per question.';

  const openSession = async (s: InterviewSessionSummary) => {
    if (s.status === 'completed') {
      navigate(`/scorecard/${s.id}`);
      return;
    }
    document.documentElement.requestFullscreen?.().catch(() => {});
    try {
      const started = await api.startInterview(s.id);
      setActiveSession(started);
      navigate(`/interview/${s.id}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to open session.', 'error');
    }
  };

  return (
    <PageMotion className="space-y-8">
      {/* Header row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[14px] text-[var(--p-muted)]">{greetingForHour()}</p>
          <h1 className="t-h2 mt-1">Welcome back, {firstName}</h1>
          <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
            {todayCount > 0
              ? `You completed ${todayCount} practice ${todayCount === 1 ? 'session' : 'sessions'} today.`
              : 'Ready for a resume-grounded voice mock interview.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => navigate('/upload')}>
            <FileUp className="h-4 w-4" />
            Upload resume
          </Button>
          <Button onClick={() => navigate('/setup')}>
            <Plus className="h-4 w-4" />
            Start mock interview
          </Button>
        </div>
      </div>

      {/* Architectural hairline-divided KPI ledger (no rainbow boxes) */}
      <Card padded={false} className="overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--p-line)]">
          {[
            {
              label: 'Sessions completed',
              value: stats?.completed_sessions ?? completed.length,
              decimals: 0,
              suffix: '',
              sub: `${sessions.length} total sessions`,
              accent: false,
            },
            {
              label: 'Average score',
              value: avgScore,
              decimals: 1,
              suffix: ' / 10',
              sub: 'Across scored answers',
              accent: true,
            },
            {
              label: 'Best score',
              value: bestScore,
              decimals: 1,
              suffix: ' / 10',
              sub: 'Personal peak',
              accent: false,
            },
            {
              label: 'Hire recommendations',
              value: stats?.hire_recommendations ?? completed.filter((s) => (s.overall_score || 0) >= 7).length,
              decimals: 0,
              suffix: '',
              sub: `${resumes.length} ${resumes.length === 1 ? 'resume' : 'resumes'} indexed`,
              accent: false,
            },
          ].map((k) => (
            <div key={k.label} className="p-6">
              <div className="text-[13px] font-medium text-[var(--p-muted)]">{k.label}</div>
              <div className={`t-stat mt-3 ${k.accent ? 'text-[var(--p-accent)]' : 'text-[var(--p-ink)]'}`}>
                {loading ? (
                  <Skeleton className="h-9 w-24" />
                ) : (
                  <AnimatedCounter value={k.value} decimals={k.decimals} suffix={k.suffix} />
                )}
              </div>
              <div className="mt-1.5 text-[13px] text-[var(--p-muted)]">{k.sub}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* Main split: Performance Progression + Lit Resume Studio Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-8 flex flex-col">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h2 className="t-card-title">Score progression</h2>
              <p className="text-[14px] text-[var(--p-muted)] mt-1">
                Overall average across completed interview sessions
              </p>
            </div>
            <Link to="/analytics" className="ts-link text-[14px] text-[var(--p-accent)] shrink-0">
              Full analytics
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {chartData.length > 0 ? (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="tsScoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--p-accent)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--p-accent)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--p-line)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    stroke="var(--p-muted)"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    stroke="var(--p-muted)"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--p-surface)',
                      border: '1px solid var(--p-line-strong)',
                      borderRadius: '10px',
                      color: 'var(--p-ink)',
                      fontSize: '13px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    isAnimationActive={false}
                    stroke="var(--p-accent)"
                    strokeWidth={2}
                    fill="url(#tsScoreFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center rounded-[12px] border border-dashed border-[var(--p-line-strong)] p-8">
              <p className="text-[16px] font-medium text-[var(--p-ink)]">No completed sessions yet</p>
              <p className="text-[14px] text-[var(--p-muted)] mt-1 max-w-sm">
                Complete your first mock interview to track progression across Accuracy, Clarity, Depth, and Relevance.
              </p>
              <Button size="sm" className="mt-5" onClick={() => navigate('/setup')} arrow>
                Start first session
              </Button>
            </div>
          )}
        </Card>

        {/* Right column: Lit sand panel holding resume index status + plain coaching note */}
        <div className="lg:col-span-4 flex flex-col gap-6">
          <Card padded={false} className="overflow-hidden flex-1 flex flex-col justify-between">
            <div className="p-6 pb-5 flex items-center justify-between">
              <h2 className="t-card-title text-[18px]">Resume index</h2>
              <Badge variant={latestResume ? 'ok' : 'warn'}>
                {latestResume ? 'Indexed' : 'Missing'}
              </Badge>
            </div>

            <TasteEffect
              effect="grain-gradient"
              seed={31}
              palette={SAND_PALETTE}
              params={{ speed: 0, grainMotion: 0, calm: 0.2, calmX: 0.4, calmY: 0.9, tint: 0.55 }}
              fallbackClass="ts-ground-sand"
              className="ts-panel mx-4 mb-4 p-4 min-h-[172px] flex items-end"
            >
              <div className="ts-frag-win relative z-10 w-full p-4 space-y-3 text-[13px]">
                {latestResume ? (
                  <>
                    <div className="flex items-center gap-2 text-[#e9edf3] font-medium truncate">
                      <FileText className="h-4 w-4 text-[#5ab9fc] shrink-0" />
                      <span className="truncate">{latestResume.filename}</span>
                    </div>
                    <p className="text-[12px] text-[#8891a1]">
                      {(latestResume.skills || []).length} skills indexed in ChromaDB
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {(latestResume.skills || []).slice(0, 5).map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 text-[12px] text-[#e9edf3]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="text-[#c6cedb]">
                      Upload a PDF or DOCX resume so questions reference your real projects.
                    </p>
                    <Button size="sm" onClick={() => navigate('/upload')}>
                      Upload resume
                    </Button>
                  </div>
                )}
              </div>
            </TasteEffect>
          </Card>

          <Card className="p-6">
            <p className="text-[13px] font-medium text-[var(--p-accent)]">Next focus</p>
            <p className="mt-2 text-[15px] leading-[1.55] text-[var(--p-ink-84)]">{coachingNote}</p>
          </Card>
        </div>
      </div>

      {/* Recent Interviews — clean hairline-ruled ledger (no nested cards inside cards) */}
      <Card>
        <div className="flex items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="t-card-title">Recent interviews</h2>
            <p className="text-[14px] text-[var(--p-muted)] mt-0.5">
              Select any completed session to open its scorecard or launch a pending round
            </p>
          </div>
          <Link to="/history" className="ts-link text-[14px] text-[var(--p-muted)] hover:text-[var(--p-ink)]">
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3 pt-2">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : sessions.length === 0 ? (
          <div className="py-10 text-center text-[15px] text-[var(--p-muted)]">
            No interview sessions recorded yet.
          </div>
        ) : (
          <div className="ts-rows">
            {sessions.slice(0, 5).map((s) => {
              const statusVariant =
                s.status === 'completed'
                  ? 'ok'
                  : s.status === 'active'
                    ? 'accent'
                    : s.status === 'aborted'
                      ? 'bad'
                      : 'warn';
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => openSession(s)}
                  className="w-full flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 px-2 -mx-2 rounded-[10px] hover:bg-[var(--p-hover-fill)] text-left transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[16px] font-medium text-[var(--p-ink)] truncate">
                      {s.target_role || 'Technical mock interview'}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[13px] text-[var(--p-muted)] font-mono">
                      <span>{new Date(s.created_at).toLocaleDateString()}</span>
                      <span>{s.num_questions} questions</span>
                      {s.duration_seconds ? <span>{Math.round(s.duration_seconds / 60)} min</span> : null}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    {s.overall_score != null && (
                      <span className="font-mono text-[16px] font-medium tabular text-[var(--p-ink)]">
                        {s.overall_score.toFixed(1)}
                        <span className="text-[var(--p-muted)] text-[13px]"> / 10</span>
                      </span>
                    )}
                    <Badge variant={statusVariant}>{s.status}</Badge>
                    <span className="text-[14px] font-medium text-[var(--p-accent)]">
                      {s.status === 'completed' ? 'Open report' : 'Launch'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>
    </PageMotion>
  );
}
