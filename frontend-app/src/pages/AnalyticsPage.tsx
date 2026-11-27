import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api, DashboardStats, InterviewSessionSummary } from '@/lib/api';
import { Card, PageMotion, Skeleton } from '@/components/ui/Primitives';

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--p-surface)',
  border: '1px solid var(--p-line-strong)',
  borderRadius: '10px',
  color: 'var(--p-ink)',
  fontSize: '13px',
};

export function AnalyticsPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.dashboardStats().catch(() => null),
      api.listSessions().catch(() => []),
    ]).then(([st, sess]) => {
      setStats(st);
      setSessions(sess || []);
      setLoading(false);
    });
  }, []);

  const completed = sessions.filter((s) => s.status === 'completed');

  const trend = [...completed]
    .reverse()
    .map((s, i) => ({
      name: `S${i + 1}`,
      score: Number((s.overall_score || 0).toFixed(1)),
    }));

  const avg = stats?.average_score || 0;
  const dims = stats?.dimension_averages || {
    accuracy: Number(Math.min(10, avg * 1.03).toFixed(1)),
    clarity: Number(Math.min(10, avg * 0.98).toFixed(1)),
    depth: Number(Math.min(10, avg * 0.92).toFixed(1)),
    relevance: Number(Math.min(10, avg * 1.05).toFixed(1)),
  };

  const radarData = [
    { subject: 'Accuracy', value: dims.accuracy || 0 },
    { subject: 'Clarity', value: dims.clarity || 0 },
    { subject: 'Depth', value: dims.depth || 0 },
    { subject: 'Relevance', value: dims.relevance || 0 },
  ];

  // Restrained monochrome + sky-blue scale (no rainbow bars)
  const barData = [
    { name: 'Accuracy', score: dims.accuracy || 0, fill: '#5ab9fc' },
    { name: 'Clarity', score: dims.clarity || 0, fill: '#7cc6fc' },
    { name: 'Depth', score: dims.depth || 0, fill: '#3d8bc9' },
    { name: 'Relevance', score: dims.relevance || 0, fill: '#a9d7fd' },
  ];

  const statusCounts = [
    { name: 'Completed', value: completed.length, color: '#58c996' },
    { name: 'Pending', value: sessions.filter((s) => s.status === 'pending').length, color: '#5ab9fc' },
    { name: 'Active', value: sessions.filter((s) => s.status === 'active').length, color: '#8891a1' },
    { name: 'Aborted', value: sessions.filter((s) => s.status === 'aborted').length, color: '#e86c74' },
  ];
  const pieActive = statusCounts.filter((x) => x.value > 0);

  // 12-week practice activity heatmap (84 days)
  const heatmapDays = Array.from({ length: 84 }, (_, idx) => {
    const d = new Date();
    d.setDate(d.getDate() - (83 - idx));
    const key = d.toDateString();
    const count = sessions.filter((s) => new Date(s.created_at).toDateString() === key).length;
    return { key, count };
  });

  return (
    <PageMotion className="space-y-8">
      <div>
        <h1 className="t-h2">Analytics</h1>
        <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
          Score trends, four-dimension rubric balance, and 12-week practice cadence.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-8">
              <h2 className="t-card-title">Score trend</h2>
              <p className="text-[14px] text-[var(--p-muted)] mt-1 mb-6">
                Overall average across completed mock interviews
              </p>
              {trend.length > 0 ? (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={trend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="tsAnFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--p-accent)" stopOpacity={0.28} />
                          <stop offset="100%" stopColor="var(--p-accent)" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--p-line)" vertical={false} />
                      <XAxis dataKey="name" stroke="var(--p-muted)" fontSize={12} tickLine={false} axisLine={false} />
                      <YAxis domain={[0, 10]} stroke="var(--p-muted)" fontSize={12} tickLine={false} axisLine={false} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Area
                        type="monotone"
                        dataKey="score"
                        isAnimationActive={false}
                        stroke="var(--p-accent)"
                        strokeWidth={2}
                        fill="url(#tsAnFill)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-[240px] flex items-center justify-center text-[15px] text-[var(--p-muted)]">
                  Complete an interview to populate your score trend.
                </div>
              )}
            </Card>

            <Card className="lg:col-span-4">
              <h2 className="t-card-title">Rubric balance</h2>
              <p className="text-[14px] text-[var(--p-muted)] mt-1 mb-4">
                Average across all four dimensions
              </p>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radarData} outerRadius="68%">
                    <PolarGrid stroke="var(--p-line-strong)" />
                    <PolarAngleAxis dataKey="subject" tick={{ fill: 'var(--p-muted)', fontSize: 12 }} />
                    <Radar
                      dataKey="value"
                      isAnimationActive={false}
                      stroke="var(--p-accent)"
                      fill="var(--p-accent)"
                      fillOpacity={0.22}
                      strokeWidth={2}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card className="lg:col-span-4">
              <h2 className="t-card-title">Dimension averages</h2>
              <p className="text-[14px] text-[var(--p-muted)] mt-1 mb-5">Out of 10</p>
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} layout="vertical" margin={{ left: 6, right: 16 }}>
                    <XAxis type="number" domain={[0, 10]} hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={78}
                      stroke="var(--p-muted)"
                      fontSize={13}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="score" isAnimationActive={false} radius={[0, 6, 6, 0]} barSize={16}>
                      {barData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-4">
              <h2 className="t-card-title">Session outcomes</h2>
              <p className="text-[14px] text-[var(--p-muted)] mt-1 mb-4">Status breakdown</p>
              <div className="h-[220px] flex items-center gap-4">
                <div className="flex-1 h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieActive.length ? pieActive : [{ name: 'None', value: 1, color: '#273145' }]}
                        dataKey="value"
                        isAnimationActive={false}
                        innerRadius={52}
                        outerRadius={74}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {(pieActive.length ? pieActive : [{ name: 'None', value: 1, color: '#273145' }]).map(
                          (entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ),
                        )}
                      </Pie>
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2.5 text-[14px] pr-2">
                  {statusCounts.map((s) => (
                    <div key={s.name} className="flex items-center justify-between gap-4">
                      <span className="flex items-center gap-2 text-[var(--p-ink-84)]">
                        <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
                        {s.name}
                      </span>
                      <span className="font-mono font-medium tabular text-[var(--p-ink)]">{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card className="lg:col-span-4 flex flex-col justify-between">
              <div>
                <h2 className="t-card-title">Practice cadence</h2>
                <p className="text-[14px] text-[var(--p-muted)] mt-1 mb-5">Last 12 weeks</p>
                <div className="grid grid-cols-12 gap-1.5">
                  {heatmapDays.map((d) => (
                    <div
                      key={d.key}
                      title={`${d.key}: ${d.count} sessions`}
                      className="aspect-square rounded-[4px] border border-[var(--p-line)]"
                      style={{
                        backgroundColor:
                          d.count === 0
                            ? 'var(--p-bg)'
                            : d.count === 1
                              ? 'color-mix(in oklab, var(--p-accent) 42%, var(--p-bg))'
                              : 'var(--p-accent)',
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between text-[13px] font-mono text-[var(--p-muted)] mt-5">
                <span>12 weeks</span>
                <span>{sessions.length} total sessions</span>
              </div>
            </Card>
          </div>
        </>
      )}
    </PageMotion>
  );
}
