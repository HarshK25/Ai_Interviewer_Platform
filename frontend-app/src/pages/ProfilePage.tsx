import { useEffect, useState } from 'react';
import { Award, CheckCircle2 } from 'lucide-react';
import { api, DashboardStats, InterviewSessionSummary } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { initialsOf } from '@/lib/utils';
import { Badge, Card, PageMotion } from '@/components/ui/Primitives';

export function ProfilePage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);

  useEffect(() => {
    Promise.all([
      api.dashboardStats().catch(() => null),
      api.listSessions().catch(() => []),
    ]).then(([st, sess]) => {
      setStats(st);
      setSessions(sess || []);
    });
  }, []);

  const completed = sessions.filter((s) => s.status === 'completed');
  const best = stats?.best_score ?? Math.max(0, ...completed.map((s) => s.overall_score || 0));
  const avg = stats?.average_score ?? 0;

  const milestones = [
    { name: 'First mock completed', unlocked: completed.length >= 1, detail: 'Finish 1 full interview session' },
    { name: 'Consistent cadence', unlocked: completed.length >= 5, detail: 'Finish 5 interview sessions' },
    { name: 'High bar (8.0+)', unlocked: best >= 8, detail: 'Score 8.0 or above on a full session' },
    { name: 'Hire recommendation', unlocked: (stats?.hire_recommendations || 0) >= 1, detail: 'Earn a Hire verdict' },
  ];

  return (
    <PageMotion className="space-y-8">
      <div>
        <h1 className="t-h2">Profile</h1>
        <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
          Candidate overview, career scores, and earned practice milestones.
        </p>
      </div>

      <Card className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className="h-16 w-16 rounded-full border border-[var(--p-line-strong)] bg-[var(--p-bg)] grid place-items-center font-display text-[22px] font-medium text-[var(--p-accent)]">
            {initialsOf(user?.full_name)}
          </div>
          <div>
            <h2 className="t-card-title text-[22px]">{user?.full_name}</h2>
            <p className="text-[15px] text-[var(--p-muted)]">{user?.email}</p>
          </div>
        </div>
        <Badge variant="neutral">Candidate workspace</Badge>
      </Card>

      <Card padded={false}>
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--p-line)]">
          <div className="p-6">
            <div className="text-[13px] font-medium text-[var(--p-muted)]">Completed rounds</div>
            <div className="t-stat mt-2">{completed.length}</div>
          </div>
          <div className="p-6">
            <div className="text-[13px] font-medium text-[var(--p-muted)]">Average score</div>
            <div className="t-stat mt-2 text-[var(--p-accent)]">{avg.toFixed(1)} / 10</div>
          </div>
          <div className="p-6">
            <div className="text-[13px] font-medium text-[var(--p-muted)]">Personal peak</div>
            <div className="t-stat mt-2">{best.toFixed(1)} / 10</div>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="t-card-title mb-4">Milestones</h2>
        <div className="ts-rows">
          {milestones.map((m) => (
            <div key={m.name} className="py-4 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                {m.unlocked ? (
                  <CheckCircle2 className="h-5 w-5 text-[var(--p-ok)] shrink-0" />
                ) : (
                  <Award className="h-5 w-5 text-[var(--p-muted)] shrink-0" />
                )}
                <div>
                  <div className="text-[16px] font-medium text-[var(--p-ink)]">{m.name}</div>
                  <div className="text-[14px] text-[var(--p-muted)]">{m.detail}</div>
                </div>
              </div>
              <Badge variant={m.unlocked ? 'ok' : 'neutral'}>
                {m.unlocked ? 'Earned' : 'Locked'}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </PageMotion>
  );
}
