import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  Check,
  Copy,
  Download,
  FileText,
  Printer,
} from 'lucide-react';
import { api, InterviewSessionSummary, ScorecardResponse } from '@/lib/api';
import { useToast } from '@/context/ToastContext';
import { Badge, Button, Card, PageMotion, ScoreRing, Skeleton } from '@/components/ui/Primitives';
import { TasteEffect } from '@/components/taste/TasteEffect';

const SKY_PALETTE = {
  bg: '#c6d3df',
  surface: '#d6e0e9',
  ink: '#25303a',
  muted: '#5d6873',
  accent: '#3f6a92',
};

const STILL_MESH = { speed: 0, calm: 0.18, calmX: 0.45, calmY: 0.9, tint: 0.6, relief: 0.35 };

export function ScorecardPage() {
  const { sessionId } = useParams<{ sessionId?: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [sessions, setSessions] = useState<InterviewSessionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>(sessionId || '');
  const [report, setReport] = useState<ScorecardResponse | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingReport, setLoadingReport] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Sync URL param into selectedId
  useEffect(() => {
    if (sessionId) setSelectedId(sessionId);
  }, [sessionId]);

  // Load user's sessions list for the Scorecards hub / switcher
  useEffect(() => {
    let active = true;
    setLoadingSessions(true);
    api
      .listSessions()
      .then((list) => {
        if (!active) return;
        setSessions(list);
        if (!sessionId && list.length > 0) {
          const preferred =
            list.find((s) => s.status === 'completed') ||
            list.find((s) => s.overall_score != null) ||
            list[0];
          if (preferred) setSelectedId(preferred.id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSessions(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  // Fetch selected scorecard (with live scoring fallback if PDF/Scorecard row isn't ready yet)
  useEffect(() => {
    if (!selectedId) {
      setReport(null);
      return;
    }
    let active = true;
    setLoadingReport(true);
    setError(null);
    api
      .getScorecard(selectedId)
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) {
          setReport(null);
          setError(err instanceof Error ? err.message : 'Scorecard is not available for this session.');
        }
      })
      .finally(() => {
        if (active) setLoadingReport(false);
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const selectSession = (id: string) => {
    setSelectedId(id);
    if (sessionId) {
      navigate(`/scorecard/${id}`, { replace: true });
    }
  };

  const handleDownloadPdf = async () => {
    if (!selectedId) return;
    setDownloadingPdf(true);
    try {
      await api.downloadPdf(selectedId);
      notify('Scorecard PDF downloaded.', 'success');
    } catch {
      notify('Server PDF is not generated yet. Opening print-to-PDF instead.', 'info');
      window.print();
    } finally {
      setDownloadingPdf(false);
    }
  };

  const copySummary = () => {
    if (!report) return;
    const text = [
      `AI Interviewer Scorecard — ${report.target_role || 'Mock Interview'}`,
      `Overall Score: ${report.overall_score.toFixed(1)} / 10 (${report.recommendation})`,
      `Dimensions: Accuracy ${report.dimension_averages.accuracy.toFixed(1)} · Clarity ${report.dimension_averages.clarity.toFixed(1)} · Depth ${report.dimension_averages.depth.toFixed(1)} · Relevance ${report.dimension_averages.relevance.toFixed(1)}`,
      '',
      `Summary: ${report.executive_summary}`,
    ].join('\n');
    navigator.clipboard.writeText(text).then(() => notify('Scorecard summary copied.', 'success'));
  };

  const scoredSessions = sessions.filter((s) => s.status === 'completed' || s.overall_score != null);
  const selectableSessions = scoredSessions.length > 0 ? scoredSessions : sessions;

  const isLoading = loadingSessions || loadingReport;

  const recVariant =
    /strong|hire/i.test(report?.recommendation || '') && !/no hire/i.test(report?.recommendation || '')
      ? 'ok'
      : /borderline|maybe/i.test(report?.recommendation || '')
        ? 'warn'
        : 'bad';

  const dimensions = report
    ? [
        { name: 'Accuracy', value: report.dimension_averages.accuracy, target: 7.0 },
        { name: 'Clarity', value: report.dimension_averages.clarity, target: 7.0 },
        { name: 'Depth', value: report.dimension_averages.depth, target: 7.0 },
        { name: 'Relevance', value: report.dimension_averages.relevance, target: 7.0 },
      ]
    : [];

  const radarData = dimensions.map((d) => ({ subject: d.name, value: d.value }));

  return (
    <PageMotion className="space-y-8">
      {/* Top Header + Session Switcher + Export Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          {sessionId && (
            <button
              type="button"
              onClick={() => navigate('/scorecards')}
              className="inline-flex items-center gap-1.5 text-[14px] text-[var(--p-muted)] hover:text-[var(--p-ink)] mb-2"
            >
              <ArrowLeft className="h-4 w-4" />
              All scorecards
            </button>
          )}
          <h1 className="t-h2">
            {report ? report.target_role || 'Interview scorecard' : 'Scorecards'}
          </h1>
          <p className="mt-1.5 text-[16px] text-[var(--p-muted)]">
            Four-dimension rubric evaluation, hiring verdict, and per-question transcript review.
          </p>
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button size="sm" variant="secondary" onClick={copySummary}>
              <Copy className="h-4 w-4" />
              Copy summary
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print
            </Button>
            <Button size="sm" loading={downloadingPdf} onClick={handleDownloadPdf}>
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
          </div>
        )}
      </div>

      {/* Session Switcher Bar (when multiple sessions exist) */}
      {selectableSessions.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {selectableSessions.slice(0, 8).map((s) => {
            const active = s.id === selectedId;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => selectSession(s.id)}
                className={`shrink-0 flex items-center gap-2.5 rounded-full border px-4 py-2 text-[14px] font-medium transition-colors ${
                  active
                    ? 'border-[var(--p-accent)] bg-[var(--p-surface)] text-[var(--p-ink)]'
                    : 'border-[var(--p-line)] text-[var(--p-muted)] hover:text-[var(--p-ink)] hover:border-[var(--p-line-strong)]'
                }`}
              >
                <span className="max-w-[200px] truncate">{s.target_role}</span>
                {s.overall_score != null && (
                  <span
                    className={`font-mono text-[13px] tabular ${
                      active ? 'text-[var(--p-accent)]' : 'text-[var(--p-muted)]'
                    }`}
                  >
                    {s.overall_score.toFixed(1)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Loading skeleton */}
      {isLoading ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Skeleton className="lg:col-span-7 h-72 rounded-[20px]" />
            <Skeleton className="lg:col-span-5 h-72 rounded-[20px]" />
          </div>
          <Skeleton className="h-28 rounded-[20px]" />
          <Skeleton className="h-64 rounded-[20px]" />
        </div>
      ) : !report ? (
        /* Clean empty / unavailable state */
        <Card className="p-10 sm:p-14 text-center space-y-5">
          <div className="mx-auto h-12 w-12 rounded-full border border-[var(--p-line-strong)] bg-[var(--p-bg)] grid place-items-center text-[var(--p-accent)]">
            <Award className="h-5 w-5" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="t-card-title text-[22px]">
              {error ? 'Scorecard still processing' : 'No scorecards available yet'}
            </h2>
            <p className="text-[15px] text-[var(--p-muted)]">
              {error
                ? 'This session has not recorded scored answers yet. Launch the interview or pick another completed session above.'
                : 'Complete a mock interview session to generate your four-dimension scorecard, radar profile, and downloadable PDF report.'}
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Button onClick={() => navigate('/setup')} arrow>
              Start mock interview
            </Button>
            <Button variant="secondary" onClick={() => navigate('/history')}>
              Browse history
            </Button>
          </div>
        </Card>
      ) : (
        <>
          {/* Hero Executive Verdict Stage: Luminous sky studio panel + 4D Radar */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card padded={false} className="lg:col-span-7 overflow-hidden">
              <TasteEffect
                effect="gradient-mesh"
                seed={14}
                palette={SKY_PALETTE}
                params={STILL_MESH}
                fallbackClass="ts-ground-sky"
                className="ts-panel h-full p-5 sm:p-7 flex items-center"
              >
                <div className="ts-frag-win relative z-10 w-full p-5 sm:p-7 flex flex-col sm:flex-row items-center sm:items-center gap-6 sm:gap-7">
                  <ScoreRing score={report.overall_score} size={136} inverted />
                  <div className="space-y-3 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge variant={recVariant}>{report.recommendation}</Badge>
                      <span className="font-mono text-[12px] text-[#8891a1]">
                        {report.question_breakdown.length}{' '}
                        {report.question_breakdown.length === 1 ? 'question' : 'questions'}
                      </span>
                      {report.created_at && (
                        <span className="font-mono text-[12px] text-[#8891a1]">
                          {new Date(report.created_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-[15px] leading-[1.6] text-[#d5dce6]">
                      {report.executive_summary}
                    </p>
                    {report.is_synthesized && (
                      <p className="text-[12px] font-mono text-[#8891a1]">
                        Live rubric synthesis · Print button exports PDF immediately
                      </p>
                    )}
                  </div>
                </div>
              </TasteEffect>
            </Card>

            <Card className="lg:col-span-5 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="t-card-title text-[18px]">Four-dimension profile</h2>
                  <p className="text-[14px] text-[var(--p-muted)] mt-0.5">
                    Balanced across technical and communication criteria
                  </p>
                </div>
                <span className="font-mono text-[13px] text-[var(--p-muted)]">Target 7.0</span>
              </div>
              <div className="h-[235px] mt-2">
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
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--p-surface)',
                        border: '1px solid var(--p-line-strong)',
                        borderRadius: '10px',
                        color: 'var(--p-ink)',
                        fontSize: '13px',
                      }}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Architectural 4-Dimension Score Ledger */}
          <Card padded={false} className="overflow-hidden">
            <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--p-line)]">
              {dimensions.map((d) => {
                const delta = d.value - d.target;
                const pct = Math.max(0, Math.min(100, d.value * 10));
                return (
                  <div key={d.name} className="p-6 space-y-3">
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-[var(--p-muted)]">{d.name}</span>
                      <span
                        className={`font-mono tabular ${
                          delta >= 0 ? 'text-[var(--p-ok)]' : 'text-[var(--p-warn)]'
                        }`}
                      >
                        {delta >= 0 ? `+${delta.toFixed(1)}` : delta.toFixed(1)}
                      </span>
                    </div>
                    <div className="t-stat">
                      {d.value.toFixed(1)}
                      <span className="text-[15px] font-normal text-[var(--p-muted)]"> / 10</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[var(--p-bg)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--p-accent)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Strengths & Focus Areas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card>
              <h2 className="t-card-title text-[18px] text-[var(--p-ok)] mb-4">Key strengths</h2>
              <div className="ts-rows">
                {report.key_strengths.map((s, i) => (
                  <div key={i} className="py-3.5 flex items-start gap-3 text-[15px] text-[var(--p-ink-84)]">
                    <span className="mt-1 h-4 w-4 rounded-full bg-[color-mix(in_oklab,var(--p-ok)_15%,transparent)] text-[var(--p-ok)] grid place-items-center shrink-0">
                      <Check className="h-2.5 w-2.5" />
                    </span>
                    <span className="leading-[1.55]">{s}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="t-card-title text-[18px] text-[var(--p-warn)] mb-4">Areas to improve</h2>
              <div className="ts-rows">
                {report.areas_for_improvement.map((s, i) => (
                  <div key={i} className="py-3.5 flex items-start gap-3 text-[15px] text-[var(--p-ink-84)]">
                    <span className="mt-1 h-4 w-4 rounded-full bg-[color-mix(in_oklab,var(--p-warn)_15%,transparent)] text-[var(--p-warn)] grid place-items-center shrink-0">
                      <ArrowUpRight className="h-2.5 w-2.5" />
                    </span>
                    <span className="leading-[1.55]">{s}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          {/* Question-by-Question Evaluation Ledger */}
          <Card>
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h2 className="t-card-title">Question-by-question breakdown</h2>
                <p className="text-[14px] text-[var(--p-muted)] mt-0.5">
                  Transcript, dimension scores, and evaluator notes for every round
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-[13px] font-mono text-[var(--p-muted)]">
                <FileText className="h-3.5 w-3.5" />
                {report.question_breakdown.length} items
              </span>
            </div>

            <div className="ts-rows">
              {report.question_breakdown.map((q, idx) => (
                <div key={idx} className="py-6 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[13px] text-[var(--p-accent)]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {q.question_type && <Badge variant="neutral">{q.question_type}</Badge>}
                        {q.difficulty && <Badge variant="neutral">{q.difficulty}</Badge>}
                      </div>
                      <h3 className="text-[17px] font-medium leading-[1.4] text-[var(--p-ink)]">
                        {q.question_text}
                      </h3>
                    </div>

                    {q.overall_score != null && (
                      <div className="font-mono text-[18px] font-medium tabular shrink-0 text-[var(--p-accent)]">
                        {q.overall_score.toFixed(1)}
                        <span className="text-[13px] text-[var(--p-muted)] font-normal"> / 10</span>
                      </div>
                    )}
                  </div>

                  {/* Per-question 4D micro-strip */}
                  {(q.accuracy_score != null || q.clarity_score != null) && (
                    <div className="flex flex-wrap gap-4 text-[13px] font-mono text-[var(--p-muted)]">
                      {q.accuracy_score != null && (
                        <span>
                          Accuracy <strong className="font-medium text-[var(--p-ink)]">{q.accuracy_score.toFixed(1)}</strong>
                        </span>
                      )}
                      {q.clarity_score != null && (
                        <span>
                          Clarity <strong className="font-medium text-[var(--p-ink)]">{q.clarity_score.toFixed(1)}</strong>
                        </span>
                      )}
                      {q.depth_score != null && (
                        <span>
                          Depth <strong className="font-medium text-[var(--p-ink)]">{q.depth_score.toFixed(1)}</strong>
                        </span>
                      )}
                      {q.relevance_score != null && (
                        <span>
                          Relevance <strong className="font-medium text-[var(--p-ink)]">{q.relevance_score.toFixed(1)}</strong>
                        </span>
                      )}
                    </div>
                  )}

                  {q.transcript && (
                    <div className="rounded-[10px] border border-[var(--p-line)] bg-[var(--p-bg)] px-4 py-3 text-[14px] leading-relaxed text-[var(--p-muted)]">
                      “{q.transcript}”
                    </div>
                  )}

                  {q.feedback && (
                    <p className="text-[15px] leading-[1.6] text-[var(--p-ink-84)]">{q.feedback}</p>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </PageMotion>
  );
}
